import { addToDayLog, getDayLog, isEmptyEntry } from '@/data/daylog';
import { getPrefs, setPrefs } from '@/data/prefs';
import { saveMeal } from '@/data/meals';
import { rememberMeal } from '@/data/myFoods';
import { logWorkout, workoutKcal, workoutLabel, workoutsSince } from '@/data/workouts';
import { WEEKLY_GOAL } from '@/features/workout/helpers';
import type { DayDoc, HealthSetupDoc, LogEntry, UserProfile, WithId } from '@/data/types';
import { isoDay, weekDates } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { firstName, n0, n1, signed } from '@/lib/format';
import { estimateMealText } from '@/services/ai';
import { SERVER_URL } from '@/services/api';
import { closeDay, getDay, getHealthSetup, parseDayNote } from '@/services/health';
import { afterAdd, bestNextStep, describeEntry, explainChange, weekSummary } from '@/services/insights';
import { totalsOf } from '@/services/portions';
import { savedItem } from '@/services/review';
import type { LogCheck } from '@/services/review';
import { recordActivity } from '@/services/scoring';
import { answerFollowUp, pendingFollowUps } from '@/services/survey';
import { km, paceOf, parseWorkout } from '@/services/workouts';
import type { ChatWorkout } from '@/services/workouts';

import { classifyMessage, GREETING_REPLY } from './classify';
import { busy, current, ensure, findMessage, patchConfirm, patchFollowUp, post, restored, say, update } from './store';
import type { ToolStep } from './store';

/** The tools one reply used; the next message posted takes them and shows them above itself. */
class Trace {
  private steps: ToolStep[] = [];
  use(name: string, detail: string): void {
    this.steps.push({ name, detail });
  }
  /** The server's own steps behind an answer (lookups, checks, the control agent), after the app's. */
  add(steps: readonly ToolStep[] | undefined): void {
    for (const s of steps ?? []) this.use(s.name, s.detail);
  }
  take(): ToolStep[] | undefined {
    const steps = this.steps;
    this.steps = [];
    return steps.length > 0 ? steps : undefined;
  }
}

const entryText = (e: LogEntry) =>
  describeEntry(e)
    .map((r) => `${r.label.toLowerCase()} ${r.value}`)
    .join(', ');

const INTENSITY_WORD = { light: 'easy', moderate: 'moderate', high: 'hard' } as const;

/** "run 30 min, 5 km, moderate". */
const workoutText = (w: ChatWorkout) =>
  [`${workoutLabel(w.type).toLowerCase()}${w.minutes ? ` ${w.minutes} min` : ''}`, w.distanceKm ? km(w.distanceKm) : null, INTENSITY_WORD[w.intensity]].filter(Boolean).join(', ');

/** "That’s 3 of 4 workouts this week, 95 minutes in all. One more to reach your weekly goal." */
function weekProgress(done: { minutes: number }[]): string {
  const minutes = done.reduce((s, w) => s + w.minutes, 0);
  const left = WEEKLY_GOAL - done.length;
  if (left <= 0) return `That’s ${done.length} workouts this week, ${n0(minutes)} minutes in all: your weekly goal of ${WEEKLY_GOAL} is reached.`;
  return `That’s ${done.length} of ${WEEKLY_GOAL} workouts this week, ${n0(minutes)} minutes in all. ${left === 1 ? 'One more' : `${left} more`} to reach your weekly goal.`;
}

/** Whether the start questions say the person smokes or uses hookah, so the parser asks about it. */
const tracksTobacco = (setup: HealthSetupDoc | null) => setup?.tobacco.cigarettes.kind === 'current' || (setup?.tobacco.hookahPerWeek ?? 0) > 0;

/**
 * What the assistant answers. The server only sorts a message (chat-reply) and reads meals
 * (meal-text); the one thing a model writes is a reply to small talk. Questions about the score are
 * answered from the person's closed days (services/insights.ts), meals are shown for confirmation
 * before anything is saved, and sleep, water and the like are entered by hand on the daily log.
 */

export const LOG_PROMPT = 'What did you eat and drink? Write it and I’ll log it. For example: lentil soup for lunch, 2 slices of bread and a glass of ayran.';
const NOT_UNDERSTOOD = 'I didn’t understand that. You can write what you ate or ask something about your score.';
const NO_FOOD = 'I couldn’t find any food to log in that message. Write what you ate (e.g. 2 slices of bread, a glass of ayran) and I’ll put it on a card.';
const OFF_TOPIC = 'I can’t help with that. I’m here for logging what you eat, your daily log and your health score.';
const MEDICAL = 'I can’t help with medication, doses or diagnoses; please ask your doctor. You can ask me anything about your habits.';
const MANUAL_HINT = 'Sleep, water, steps, tobacco and alcohol are entered by hand on the Daily log screen; it takes a few taps.';
const MANUAL_ALSO = 'I put the food on the card. You can enter sleep, water and the rest on the Daily log screen.';
const EXERCISE_HINT = 'You can add exercise from the Workout tab; its calories are worked out from the type and duration.';
const SETUP_FIRST = 'Let’s answer the starting questions first: your score and daily targets are calculated from them.';
const NOT_CONNECTED = 'The server is not connected, so your score cannot be calculated. Add EXPO_PUBLIC_AI_URL to mobile/.env and restart the app.';

/** What the chat screen knows live: the profile, the closed days and today's log. */
export interface Live {
  uid: string;
  /** The day `todayLog` belongs to (yyyy-mm-dd). */
  date: string;
  profile: WithId<UserProfile>;
  days: DayDoc[];
  todayLog: LogEntry;
}

let live: Live | null = null;
let waiting: (() => void)[] = [];

function wake() {
  const resolve = waiting;
  waiting = [];
  for (const r of resolve) r();
}

/** The chat screen hands over its data whenever it changes. */
export function provide(next: Live): void {
  live = next;
  wake();
}

/** The screen closed: replies still waiting for data wait for the next open. */
export function withdraw(old: Live): void {
  if (live === old) live = null;
}

function readyNow(uid: string): Live | null {
  const s = current();
  // Right after midnight the screen may still hold yesterday's log: wait for it to hand over today's.
  const fresh = live?.uid === uid && live.date === isoDay();
  return fresh && s.uid === uid && (s.setup !== undefined || s.setupError !== null) ? live : null;
}

/** Waits until the screen's data and the health setup have loaded. */
async function ready(uid: string): Promise<Live> {
  let ctx = readyNow(uid);
  while (!ctx) {
    await new Promise<void>((resolve) => waiting.push(resolve));
    ctx = readyNow(uid);
  }
  return ctx;
}

/** Loads (or refreshes) the health setup; the screen calls it when it opens. */
export function loadSetup(uid: string): void {
  ensure(uid);
  getHealthSetup(uid).then(
    (setup) => {
      update(uid, () => ({ setup, setupError: null }));
      wake();
    },
    (e) => {
      if (current().setup === undefined) update(uid, () => ({ setupError: friendlyError(e) }));
      wake();
    },
  );
}

// English first; the Turkish phrasings of the quick prompts still match.
const CLOSE = /\b(close|end|wrap up|finish) (the |my )?(day|today)\b|günü kapat/;
const WHY = /\bwhy\b|how come|neden|niye/;
const WHY_ABOUT = /\b(drop|dropped|drops|fall|fell|falling|down|lower|decrease|decreased|score)\b|düş|skor/;
const SUMMARY = /\bsummar|\bsum up\b|\brecap\b|\boverview\b|how was my week|özet/;
const NEXT = /what (should|can|could) i do|what would help|help (me )?(the )?most|what to do today|best (next )?(step|thing)|ne yapsam|işe yarar|ne yapmalı/;

/** What a message asks for: a question about the score, closing the day, or a note to log. */
export function intentOf(text: string): 'why' | 'summary' | 'next' | 'close' | 'note' {
  const t = text.toLowerCase().replace(/[’`]/g, "'");
  if (CLOSE.test(t)) return 'close';
  if (WHY.test(t) && WHY_ABOUT.test(t)) return 'why';
  if (SUMMARY.test(t)) return 'summary';
  if (NEXT.test(t)) return 'next';
  return 'note';
}

/** "712 → 715 (+3)"; with one decimal when the score moved less than a whole point. */
function scoreMove(a: number, b: number): string {
  const whole = Math.round(b) - Math.round(a);
  if (whole !== 0) return `${n0(a)} → ${n0(b)} (${signed(whole)})`;
  return `${n1(a)} → ${n1(b)} (${signed(b - a, 1)})`;
}

const badgeLines = (names: string[]) => names.map((name) => `New badge: ${name}.`);

function postSetupFirst(uid: string) {
  const { messages } = current();
  const last = messages[messages.length - 1];
  if (last?.kind !== 'setup') post(uid, { kind: 'setup', text: SETUP_FIRST });
}

/** Opens the chat: sends `q` as the first message, or starts with the log prompt or a greeting. */
export async function open(uid: string, params: { q?: string; intent?: string }): Promise<void> {
  // The day's saved conversation first, so the greeting is not repeated on top of it.
  await restored(uid);
  const q = params.q?.trim();
  if (q) return send(uid, q);
  const logIntent = params.intent === 'log';
  // Coming back to an ongoing conversation needs no opener and no typing bubble.
  const quiet = !logIntent && current().messages.length > 0;
  if (!quiet) busy(uid, 1);
  try {
    const ctx = await ready(uid);
    const s = current();
    if (s.setup === null) return postSetupFirst(uid);
    if (logIntent) {
      const last = s.messages[s.messages.length - 1];
      if (!(last?.kind === 'text' && last.text === LOG_PROMPT)) say(uid, LOG_PROMPT);
      return;
    }
    if (s.messages.length === 0) {
      say(uid, `Hi ${firstName(ctx.profile.displayName)}. You can ask me about your score or write what you ate and drank today.`);
    }
  } finally {
    if (!quiet) busy(uid, -1);
  }
  await askFollowUp(uid);
}

/** A message from the person: shown at once, answered when the data is there. */
export async function send(uid: string, raw: string): Promise<void> {
  const text = raw.trim();
  if (!text) return;
  post(uid, { kind: 'user', text });
  busy(uid, 1);
  let awaitsDecision = false;
  const trace = new Trace();
  try {
    const ctx = await ready(uid);
    awaitsDecision = await reply(uid, ctx, text, trace);
  } catch (e) {
    say(uid, friendlyError(e), trace.take());
  } finally {
    busy(uid, -1);
  }
  // A follow-up question would crowd an open confirmation card; it comes after Add instead.
  if (!awaitsDecision) await askFollowUp(uid);
}

/** Answers one message; true when it left a confirmation card waiting for Add or Edit. */
async function reply(uid: string, ctx: Live, text: string, trace: Trace): Promise<boolean> {
  const { setup } = current();
  if (setup === null) {
    postSetupFirst(uid);
    return false;
  }
  const days = `${ctx.days.length} closed ${ctx.days.length === 1 ? 'day' : 'days'}`;
  switch (intentOf(text)) {
    case 'why':
      trace.use('read_score_history', days);
      trace.use('explain_score_change', 'compared the last two days');
      say(uid, explainChange(ctx.days), trace.take());
      return false;
    case 'summary':
      trace.use('read_score_history', days);
      trace.use('summarize_week', 'last 7 days');
      say(uid, weekSummary(ctx.days), trace.take());
      return false;
    case 'next':
      trace.use('read_today_log', entryText(ctx.todayLog) || 'nothing logged yet');
      trace.use('suggest_next_step', 'against your daily targets');
      say(uid, bestNextStep(ctx.days, setup ?? null, ctx.todayLog), trace.take());
      return false;
    case 'close':
      trace.use('read_today_log', entryText(ctx.todayLog) || 'nothing logged yet');
      await closeToday(uid, ctx, trace);
      return false;
    default:
      return readMessage(uid, ctx, setup ?? null, text, trace);
  }
}

/** Sleep, water, steps, tobacco or alcohol in a note, read by the server; null when it found none or is not reachable. */
async function readLog(text: string, setup: HealthSetupDoc | null, trace: Trace): Promise<{ entry: LogEntry; questions: string[]; checks?: LogCheck[] } | null> {
  if (!SERVER_URL) return null;
  try {
    const res = await parseDayNote(text, tracksTobacco(setup));
    trace.use('parse_daily_log', entryText(res.entry) || 'nothing to log');
    trace.add(res.tools);
    return isEmptyEntry(res.entry) ? null : res;
  } catch {
    trace.use('parse_daily_log', 'failed');
    return null;
  }
}

/** Anything else: the server says what it is; only a meal goes on to a confirmation card. */
async function readMessage(uid: string, ctx: Live, setup: HealthSetupDoc | null, text: string, trace: Trace): Promise<boolean> {
  const message = await classifyMessage(text);
  trace.use('classify_message', message.intent === 'manual' ? 'daily log entry' : message.intent.replace('_', ' '));
  switch (message.intent) {
    case 'chat':
      say(uid, message.reply ?? GREETING_REPLY, trace.take());
      return false;
    case 'off_topic':
      say(uid, OFF_TOPIC, trace.take());
      return false;
    case 'medical':
      say(uid, MEDICAL, trace.take());
      return false;
    case 'unclear':
      say(uid, NOT_UNDERSTOOD, trace.take());
      return false;
    case 'score': {
      const score = ctx.profile.healthScore;
      trace.use('read_health_score', score === undefined ? 'no score yet' : `${n0(score)} / 1000`);
      say(uid, [score === undefined ? null : `Your score is ${n0(score)} / 1000 right now.`, bestNextStep(ctx.days, setup, ctx.todayLog)].filter(Boolean).join(' '), trace.take());
      return false;
    }
    case 'manual': {
      // Water, cigarettes and the like go on a card like a meal; without the server they are entered by hand.
      const log = await readLog(text, setup, trace);
      if (!log) {
        post(uid, { kind: 'manual', text: MANUAL_HINT, target: 'log', tools: trace.take() });
        return false;
      }
      post(uid, { kind: 'confirm', note: text, entry: log.entry, meal: null, questions: log.questions, checks: log.checks, state: 'open', tools: trace.take() });
      return true;
    }
    case 'exercise':
      return readWorkout(uid, text, trace);
    case 'food':
      return readMeal(uid, text, setup, message.mentionsManual, trace);
  }
}

/** A workout note: the server reads kind, minutes and distance; it is saved to the Workout tab only after Add. */
async function readWorkout(uid: string, text: string, trace: Trace): Promise<boolean> {
  let workout: ChatWorkout | null = null;
  try {
    workout = await parseWorkout(text);
    if (SERVER_URL) trace.use('parse_workout', workout ? workoutText(workout) : 'no workout found');
  } catch {
    trace.use('parse_workout', 'failed');
  }
  if (!workout) {
    post(uid, { kind: 'manual', text: EXERCISE_HINT, target: 'workout', tools: trace.take() });
    return false;
  }
  if (workout.minutes === null) {
    const what = workoutLabel(workout.type).toLowerCase();
    say(uid, `How long was your ${what === 'other' ? 'workout' : what}? Write it with the time, like “ran 30 min, 5 km”, and I’ll put it on a card.`, trace.take());
    return false;
  }
  post(uid, { kind: 'confirm', note: text, entry: {}, meal: null, workout, state: 'open', tools: trace.take() });
  return true;
}

/** A meal note: the server reads the foods; they are saved only after Add. */
async function readMeal(uid: string, text: string, setup: HealthSetupDoc | null, mentionsManual: boolean, trace: Trace): Promise<boolean> {
  let meal;
  try {
    meal = await estimateMealText(text);
  } catch (e) {
    trace.use('estimate_meal', 'failed');
    say(uid, friendlyError(e), trace.take());
    return false;
  }
  trace.use('estimate_meal', meal.items.length === 0 ? 'no food found' : `${meal.items.length} ${meal.items.length === 1 ? 'item' : 'items'}, ${n0(meal.totalKcal)} kcal`);
  trace.add(meal.tools);
  // Water, cigarettes and the like in the same note go on the same card.
  const log = mentionsManual ? await readLog(text, setup, trace) : null;
  if (meal.items.length === 0 && !log) {
    // "Not found in the list: …" says more than a plain "not understood" (older servers wrote it in Turkish).
    say(uid, meal.note && /not found in the list:|bulunamadı:/i.test(meal.note) ? meal.note : NO_FOOD, trace.take());
    return false;
  }
  const food = meal.items.length > 0 ? meal : null;
  post(uid, { kind: 'confirm', note: text, entry: log?.entry ?? {}, meal: food, questions: log?.questions, checks: log?.checks, state: 'open', tools: trace.take() });
  if (mentionsManual && !log) post(uid, { kind: 'manual', text: MANUAL_ALSO, target: 'log' });
  return true;
}

/** Add: adds the entry to today's log and saves the meal. Steps already done are not repeated on a retry. */
export async function add(uid: string, id: string): Promise<void> {
  const card = findMessage(id);
  if (card?.kind !== 'confirm' || card.state !== 'open') return;
  patchConfirm(uid, id, { state: 'adding' });
  post(uid, { kind: 'user', text: 'Add' });
  busy(uid, 1);
  const trace = new Trace();
  try {
    const ctx = await ready(uid);
    const closed = (await getDay(uid)) !== null;
    const hasEntry = !isEmptyEntry(card.entry);
    let total = card.total;
    // Once today is closed its log is no longer read, so only the meal is saved.
    if (hasEntry && !closed && !total) {
      total = await addToDayLog(uid, card.entry);
      patchConfirm(uid, id, { total });
    }
    if (hasEntry && !closed) trace.use('add_to_daily_log', entryText(card.entry));
    const meal = card.meal;
    let badges: string[] = [];
    if (meal && !card.mealSaved) {
      await saveMeal(uid, {
        photo: null,
        items: meal.items.map(savedItem),
        totalKcal: meal.totalKcal,
        source: meal.model === 'mock' ? 'mock' : 'ai',
        model: meal.model,
        totals: totalsOf(meal.items),
      });
      patchConfirm(uid, id, { mealSaved: true });
      // A food found outside the table is kept with the person's own foods, so it is not researched again.
      if (meal.model !== 'mock') void rememberMeal(uid, meal.items.map((item) => ({ estimated: item, item })));
      trace.use('save_meal', `${n0(meal.totalKcal)} kcal`);
      // Points and badges are extras: the meal is saved even if they fail.
      badges = await recordActivity(uid, { type: 'meal_logged' }, ctx.profile.badges ?? []).catch(() => []);
    }
    // A workout goes to the Workout tab (and today's activity when the day is closed).
    const workout = card.workout?.minutes ? card.workout : null;
    let workoutLines: (string | null)[] = [];
    if (workout && workout.minutes) {
      const kcal = workoutKcal(workout.type, workout.minutes, workout.intensity, current().setup?.body?.weightKg || undefined);
      if (!card.workoutSaved) {
        await logWorkout(uid, {
          type: workout.type,
          minutes: workout.minutes,
          intensity: workout.intensity,
          date: isoDay(),
          weightKg: current().setup?.body?.weightKg || undefined,
          distanceKm: workout.distanceKm,
        });
        patchConfirm(uid, id, { workoutSaved: true });
        trace.use('save_workout', `${workoutText(workout)}, ≈${n0(kcal)} kcal`);
        const more = await recordActivity(uid, { type: 'workout_logged', meta: { minutes: workout.minutes } }, ctx.profile.badges ?? []).catch(() => []);
        badges = [...badges, ...more];
      }
      const pace = paceOf(workout);
      workoutLines = [
        `${workoutLabel(workout.type)} saved: ${workout.minutes} min${workout.distanceKm ? `, ${km(workout.distanceKm)}` : ''}${pace ? ` at ${pace}` : ''}, about ${n0(kcal)} kcal.`,
      ];
      try {
        const week = weekDates();
        const done = (await workoutsSince(uid, week[0])).filter((w) => week.includes(w.date));
        trace.use('check_weekly_goal', `${done.length} of ${WEEKLY_GOAL} workouts this week`);
        workoutLines.push(weekProgress(done));
      } catch {
        // The progress line is an extra: the workout is saved.
      }
      if (closed) workoutLines.push('Today’s score is already closed, so these minutes count from tomorrow’s activity on.');
    }
    // The offline estimate is a fixed sample, not the person's meal: the reply says so.
    const mealLine = meal ? `${meal.model === 'mock' ? 'Sample meal' : 'Meal'} saved: ${n0(meal.totalKcal)} kcal.` : null;
    let lines: (string | null)[] = [];
    if (hasEntry || meal) {
      if (!closed) lines = [afterAdd(card.entry, total ?? ctx.todayLog, current().setup ?? null), mealLine];
      else if (hasEntry) lines = [mealLine, 'Today’s score is already closed; water, steps and the rest count from tomorrow.'];
      else lines = [mealLine, 'Today’s score is already closed, so this meal won’t count toward it.'];
    } else if (workout) lines = ['Added.'];
    lines = [...lines, ...workoutLines];
    patchConfirm(uid, id, { state: 'added', outcome: !closed || workout ? 'Added' : meal ? 'Meal added' : 'Not added' });
    if (!closed && hasEntry) trace.use('check_daily_targets', current().setup?.targets ? 'compared with your targets' : 'no targets yet');
    say(uid, [...lines.filter((l) => l !== null), ...badgeLines(badges)].join(' '), trace.take());
    if (!closed && card.questions?.length) say(uid, ['Before you close the day, you can also tell me:', ...card.questions].join('\n'));
  } catch (e) {
    patchConfirm(uid, id, { state: 'open' });
    say(uid, friendlyError(e), trace.take());
  } finally {
    busy(uid, -1);
  }
  await askFollowUp(uid);
}

/** Edit: the card is set aside and its note goes back to the input. Returns the note, or null. */
export function fix(uid: string, id: string): string | null {
  const card = findMessage(id);
  if (card?.kind !== 'confirm' || card.state !== 'open') return null;
  patchConfirm(uid, id, { state: 'dismissed', outcome: 'Not added' });
  return card.note;
}

/** Closes today: the server scores the day and moves the health score. */
async function closeToday(uid: string, ctx: Live, trace: Trace): Promise<void> {
  const { setup, setupError } = current();
  const score = ctx.profile.healthScore;
  if (!setup || score === undefined) {
    if (setupError) say(uid, setupError);
    else postSetupFirst(uid);
    return;
  }
  if (!SERVER_URL) {
    say(uid, NOT_CONNECTED);
    return;
  }
  try {
    const day = await closeDay(uid, setup, score, await getDayLog(uid));
    trace.use('score_day', `${n0(day.dayScore)} points today`);
    update(uid, () => ({ closedToday: true }));
    const badges = await recordActivity(uid, { type: 'checkin_done', meta: { streak: day.streak ?? 0 } }, ctx.profile.badges ?? []).catch(() => []);
    const move =
      Math.abs(day.scoreAfter - day.scoreBefore) < 0.05 ? `Your score is ${n0(day.scoreAfter)}, unchanged.` : `Your score: ${scoreMove(day.scoreBefore, day.scoreAfter)}.`;
    const text = [`Day closed. Today’s points: ${n0(day.dayScore)}.`, move, ...badgeLines(badges)].join(' ');
    post(uid, { kind: 'closed', text, items: day.items, tools: trace.take() });
  } catch (e) {
    say(uid, friendlyError(e), trace.take());
  }
}

/** Asks the next skipped survey question, at most one a calendar day. Answers need the server, so none is asked without it. */
async function askFollowUp(uid: string): Promise<void> {
  const s = current();
  if (!SERVER_URL || s.uid !== uid || s.followUp !== 'unchecked' || s.pending > 0) return;
  const next = pendingFollowUps(s.setup ?? null)[0];
  if (!next) return;
  update(uid, () => ({ followUp: 'checking' }));
  const today = isoDay();
  // Kept with the account (settings/prefs), so another device does not ask the same day again.
  const asked = await getPrefs(uid).then((p) => p.followUpAskedOn ?? null, () => null);
  update(uid, () => ({ followUp: 'done' }));
  if (asked === today) return;
  await setPrefs(uid, { followUpAskedOn: today }).catch(() => undefined);
  post(uid, { kind: 'followup', key: next.key, question: next.question, options: [...next.options], state: 'open' });
}

/** An answer to the follow-up question: the start score is recomputed and the health score shifts by the change. */
export async function choose(uid: string, id: string, option: number): Promise<void> {
  const question = findMessage(id);
  if (question?.kind !== 'followup' || question.state !== 'open') return;
  patchFollowUp(uid, id, { state: 'busy', chosen: option });
  post(uid, { kind: 'user', text: question.options[option] });
  busy(uid, 1);
  try {
    const ctx = await ready(uid);
    const { setup, setupError } = current();
    const score = ctx.profile.healthScore;
    if (!setup || score === undefined) throw new Error(setupError ?? SETUP_FIRST);
    if (!SERVER_URL) throw new Error(NOT_CONNECTED);
    const res = await answerFollowUp(uid, setup, score, question.key, option);
    update(uid, () => ({ setup: res.setup }));
    patchFollowUp(uid, id, { state: 'answered' });
    say(uid, Math.abs(res.score - score) < 0.05 ? 'Thanks, your score is unchanged.' : `Thanks. Your score was updated: ${scoreMove(score, res.score)}.`);
  } catch (e) {
    patchFollowUp(uid, id, { state: 'open', chosen: undefined });
    say(uid, friendlyError(e));
  } finally {
    busy(uid, -1);
  }
}

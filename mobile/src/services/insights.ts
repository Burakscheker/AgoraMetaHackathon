import type { DayDoc, HealthSetupDoc, LogEntry } from '@/data/types';
import { dur, n0, n1, signed, water } from '@/lib/format';

/**
 * The chat's answers about the score, written from the person's own closed days. No model is
 * involved: every sentence comes from numbers the app already has.
 */

const ITEMS = ['nutrition', 'activity', 'sleep', 'water', 'tobacco', 'alcohol'] as const;
type Item = (typeof ITEMS)[number];

const NAME: Record<Item, string> = { nutrition: 'beslenme', activity: 'hareket', sleep: 'uyku', water: 'su', tobacco: 'sigara', alcohol: 'alkol' };

const pct = (v: number) => `%${Math.round(v * 100)}`;

/** Average share (0–1) each item earned over some days; null when never entered. */
function averages(days: readonly DayDoc[]): Record<Item, number | null> {
  const out = {} as Record<Item, number | null>;
  for (const k of ITEMS) {
    const vals = days.map((d) => d.items?.[k]).filter((v): v is number => typeof v === 'number');
    out[k] = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  }
  return out;
}

const ranked = (avg: Record<Item, number | null>) =>
  ITEMS.filter((k) => avg[k] !== null).sort((a, b) => (avg[a] as number) - (avg[b] as number));

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}` : names[0] ?? '');

/** "Skorum neden düştü?": the change over the last `window` closed days and what pulled it. */
export function explainChange(days: readonly DayDoc[], window = 7): string {
  if (days.length < 2) return 'Henüz yeterli gün yok. Birkaç günü kapattıktan sonra skorundaki değişimi açıklayabilirim.';
  const recent = days.slice(-window);
  const before = days.slice(-2 * window, -window);
  const start = recent[0].scoreBefore;
  const end = recent[recent.length - 1].scoreAfter;
  const delta = end - start;
  const now = averages(recent);
  const weakest = ranked(now).slice(0, 2);
  let text =
    delta < 0
      ? `Son ${recent.length} günde skorun ${n0(start)} → ${n0(end)} oldu (${signed(delta)}).`
      : `Skorun düşmedi: son ${recent.length} günde ${n0(start)} → ${n0(end)} (${signed(delta)}).`;
  if (weakest.length) text += ` En zayıf kalemlerin ${list(weakest.map((k) => `${NAME[k]} (${pct(now[k] as number)})`))}.`;
  if (before.length) {
    const prev = averages(before);
    const drops = ITEMS.filter((k) => now[k] !== null && prev[k] !== null && (now[k] as number) < (prev[k] as number) - 0.05).sort(
      (a, b) => (now[a] as number) - (prev[a] as number) - ((now[b] as number) - (prev[b] as number)),
    );
    if (drops.length) text += ` Önceki günlere göre en çok ${NAME[drops[0]]} geriledi.`;
  }
  return text;
}

/** "Bu haftayı özetle". */
export function weekSummary(days: readonly DayDoc[]): string {
  const week = days.slice(-7);
  if (week.length === 0) return 'Bu hafta henüz kapattığın bir gün yok. Akşam günü kapatınca özet çıkarabilirim.';
  const avgDay = week.reduce((s, d) => s + d.dayScore, 0) / week.length;
  const start = week[0].scoreBefore;
  const end = week[week.length - 1].scoreAfter;
  const order = ranked(averages(week));
  const avg = averages(week);
  let text = `Son ${week.length} günü kapattın. Ortalama gün puanın ${n0(avgDay)}, skorun ${n0(start)} → ${n0(end)} (${signed(end - start)}).`;
  const best = order[order.length - 1];
  const worst = order[0];
  if (best) text += ` En iyi giden: ${NAME[best]} (${pct(avg[best] as number)}).`;
  if (worst && worst !== best) text += ` Geliştirebileceğin: ${NAME[worst]} (${pct(avg[worst] as number)}).`;
  return text;
}

/** "Bugün ne yapsam en çok işe yarar?": the weakest recent item and one concrete step for it. */
export function bestNextStep(days: readonly DayDoc[], setup: HealthSetupDoc | null, today: LogEntry): string {
  const t = setup?.targets;
  const order = ranked(averages(days.slice(-3)));
  const weakest = order[0];
  const waterLeft = t ? Math.max(0, t.waterMl - (today.waterMl ?? 0)) : 0;
  switch (weakest) {
    case 'water':
      return t && waterLeft > 0
        ? `Su son günlerde en zayıf kalemin. Bugün ${water(today.waterMl ?? 0)} içtin, hedefin ${water(t.waterMl)}: ${water(waterLeft)} daha içersen su kalemi tam olur.`
        : 'Su son günlerde en zayıf kalemin. Gün boyunca yanında bir şişe su tutmak en kolay adım.';
    case 'activity':
      return t
        ? `Hareket son günlerde en zayıf kalemin. Hedefin günde ${n0(t.steps)} adım ya da ${t.exerciseMinutes} dakika egzersiz; 30 dakikalık tempolu bir yürüyüş en hızlı katkı olur.`
        : 'Hareket son günlerde en zayıf kalemin. 30 dakikalık tempolu bir yürüyüş en hızlı katkı olur.';
    case 'sleep':
      return 'Uyku son günlerde en zayıf kalemin. Bu akşam 7–9 saat uyumayı hedefle; her gün aynı saatte yatmak da puan getirir.';
    case 'nutrition':
      return 'Beslenme son günlerde en zayıf kalemin. Öğünlerini fotoğrafla ya da yazarak kaydet; sebze, meyve ve lif beslenme puanını en çok artıranlar.';
    case 'tobacco':
      return setup?.tobaccoBaselinePerDay
        ? `Sigara son günlerde en zayıf kalemin. Başlangıçtaki günde ${n1(setup.tobaccoBaselinePerDay, 1, true)} sigaranın altında kalan her gün puan getirir; bugün bir tane azaltmak bile sayılır.`
        : 'Sigara son günlerde en zayıf kalemin. Bugün bir tane azaltmak bile sayılır.';
    case 'alcohol':
      return 'Alkol son günlerde en zayıf kalemin. Bu hafta alkolsüz geçen her gün bu kalemi toparlar.';
    default:
      return t
        ? `Bugün için en sağlam adımlar: ${water(t.waterMl)} su, ${n0(t.steps)} adım ve akşam günü kapatmak.`
        : 'Bugün su, adım ve uyku kayıtlarını girip akşam günü kapatmak en çok işe yarar.';
  }
}

/** Rows for a confirmation card: what a note adds to today ("Su", "+500 ml"). */
export function describeEntry(e: LogEntry): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  if (e.waterMl !== undefined) rows.push({ label: 'Su', value: `+${water(e.waterMl)}` });
  if (e.steps !== undefined) rows.push({ label: 'Adım', value: n0(e.steps) });
  if (e.exerciseMinutes !== undefined) rows.push({ label: 'Egzersiz', value: `+${e.exerciseMinutes} dk` });
  if (e.sleep) rows.push({ label: 'Uyku', value: dur(e.sleep.hours) });
  if (e.cigarettes !== undefined) rows.push({ label: 'Sigara', value: e.cigarettes === 0 ? 'Yok' : `+${e.cigarettes}` });
  if (e.hookahSessions !== undefined) rows.push({ label: 'Nargile', value: e.hookahSessions === 0 ? 'Yok' : `+${e.hookahSessions}` });
  if (e.alcoholDrinks !== undefined) rows.push({ label: 'Alkol', value: e.alcoholDrinks === 0 ? 'Yok' : `+${String(e.alcoholDrinks).replace('.', ',')} içki` });
  return rows;
}

/** The reply after a note is added: where today stands against the targets. */
export function afterAdd(added: LogEntry, total: LogEntry, setup: HealthSetupDoc | null): string {
  const t = setup?.targets;
  const parts: string[] = [];
  if (added.waterMl !== undefined && total.waterMl !== undefined) {
    const left = t ? t.waterMl - total.waterMl : null;
    parts.push(
      left === null
        ? `Bugün suda ${water(total.waterMl)}.`
        : left > 0
          ? `Bugün suda ${water(total.waterMl)}, hedefe ${water(left)} kaldı.`
          : `Bugün suda ${water(total.waterMl)}, hedefine ulaştın.`,
    );
  }
  if (added.steps !== undefined && total.steps !== undefined)
    parts.push(t ? `Adımın ${n0(total.steps)} / ${n0(t.steps)}.` : `Adımın ${n0(total.steps)}.`);
  if (added.exerciseMinutes !== undefined && total.exerciseMinutes !== undefined) parts.push(`Bugün toplam ${total.exerciseMinutes} dk egzersiz.`);
  if (added.sleep) parts.push(`Uykun ${dur(added.sleep.hours)} olarak kaydedildi.`);
  if (added.cigarettes !== undefined && total.cigarettes !== undefined) parts.push(`Bugün toplam ${total.cigarettes} sigara.`);
  if (added.alcoholDrinks !== undefined && total.alcoholDrinks !== undefined) parts.push(`Bugün toplam ${String(total.alcoholDrinks).replace('.', ',')} içki.`);
  return ['Eklendi.', ...parts].join(' ');
}

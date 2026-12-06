/**
 * The alert agent's first half, in code: the score engine's day items decide whether there is
 * anything to tell the person. No model decides a threshold; one only writes the words (write.ts).
 */

/** A day item's fraction (0 bad … 1 on target) below this raises an alert. */
export const ALERT_LIMITS = { water: 0.5, sleep: 0.5, nutrition: 0.4, tobacco: 0.5, activity: 0.25 } as const;
export type AlertTopic = keyof typeof ALERT_LIMITS;

export interface Alert {
  topic: AlertTopic;
  /** The item's fraction today, 0–1. */
  fraction: number;
  /** Numbers the text may use; nothing else. */
  facts: Record<string, number>;
  /** The engine's own wording: used when the model is off or fails. */
  text: string;
}

const PLAIN: Record<AlertTopic, string> = {
  water: "You're well under your water target today. A glass now helps.",
  sleep: "Last night's sleep was short of your target. An earlier night would help your score.",
  nutrition: "Today's meals are far from your targets. Check the Food tab before dinner.",
  tobacco: "Cigarettes are above your usual today.",
  activity: "Not much movement today yet. A short walk counts.",
};

/** At most two alerts a day, worst first. */
export function decideAlerts(items: Record<string, number | null>, facts: Partial<Record<AlertTopic, Record<string, number>>> = {}): Alert[] {
  const out: Alert[] = [];
  for (const topic of Object.keys(ALERT_LIMITS) as AlertTopic[]) {
    const fraction = items[topic];
    if (typeof fraction !== "number" || fraction >= ALERT_LIMITS[topic]) continue;
    out.push({ topic, fraction: Math.round(fraction * 100) / 100, facts: facts[topic] ?? {}, text: PLAIN[topic] });
  }
  return out.sort((a, b) => a.fraction - b.fraction).slice(0, 2);
}

/** Every number in a written alert must be one of its facts, so the model cannot invent one. */
export function alertNumbersOk(text: string, alert: Alert): boolean {
  const allowed = new Set(Object.values(alert.facts).map((n) => String(Math.round(n * 10) / 10)));
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).every((n) => allowed.has(n.replace(",", ".")));
}

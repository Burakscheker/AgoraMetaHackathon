import { z } from "zod";

/**
 * The app's what-if simulation (mobile/src/engine) asks the model two things: turn a question into
 * lever changes (intake) and explain a finished result. The numbers always come from the engine.
 */

/** Lever values the app sends: last caffeine (h), screens off (h), bedtime spread (± h), horizon (days). */
export const LeverSchema = z.object({
  c: z.number(),
  s: z.number(),
  r: z.number(),
  h: z.union([z.literal(14), z.literal(365), z.literal(3650)]),
});
export type Lever = z.infer<typeof LeverSchema>;

/** What the model returns: null for every lever the question does not touch. */
export const ParseModelSchema = z.object({
  c: z.number().nullable(),
  s: z.number().nullable(),
  r: z.number().nullable(),
  h: z.union([z.literal(14), z.literal(365), z.literal(3650)]).nullable(),
  refused: z.string().nullable(),
});

export const PARSE_SYSTEM_PROMPT = `You are the intake agent of HealthOps, a habit simulator for sleep.
The person asks a "what if" question. Turn it into changes to these levers. Answer in JSON:
{"c":number|null,"s":number|null,"r":number|null,"h":14|365|3650|null,"refused":string|null}
- c: time of the last caffeine (coffee, tea, cola, energy drink), as a clock hour: 14:30 = 14.5. Range 12-21.
- s: time screens go off, clock hour; after midnight add 24 (00:30 = 24.5). Range 21-26.
- r: bedtime spread in hours (± how much bedtime varies). "Same bedtime every night" = 0.25. Range 0.2-1.4.
- h: horizon in days: about two weeks = 14, a year = 365, ten years or "for years" = 3650.
- null for every lever the question does not mention. Never copy the current values back.
  "Stop coffee" without a time means c = 14.
- If the question is about drugs, medication, supplements, doses or a diagnosis, set every lever to null and
  "refused" to one polite English sentence: HealthOps covers habits only, ask a doctor or pharmacist.
  Otherwise "refused": null.`;

/** A value the question set, clamped to the slider range; anything implausible counts as "unchanged". */
function pick(v: number | null, lo: number, hi: number, okLo: number, okHi: number): number | null {
  return v === null || !Number.isFinite(v) || v < okLo || v > okHi ? null : Math.min(hi, Math.max(lo, v));
}

export function applyParse(current: Lever, out: z.infer<typeof ParseModelSchema>): { lever: Lever; refused?: string } {
  if (out.refused?.trim()) return { lever: current, refused: out.refused.trim().slice(0, 300) };
  return {
    lever: {
      c: pick(out.c, 12, 21, 6, 24) ?? current.c,
      s: pick(out.s, 21, 26, 18, 30) ?? current.s,
      r: pick(out.r, 0.2, 1.4, 0.1, 3) ?? current.r,
      h: out.h ?? current.h,
    },
  };
}

export const SummarySchema = z.object({
  perNightMin: z.tuple([z.number(), z.number()]),
  medianMin: z.number(),
  total: z.object({ lo: z.number(), hi: z.number(), unit: z.enum(["days", "hours"]) }),
  focusHours: z.tuple([z.number(), z.number()]),
  energy: z.tuple([z.number(), z.number()]),
});
export type Summary = z.infer<typeof SummarySchema>;

export const EXPLAIN_SYSTEM_PROMPT = `You explain one HealthOps simulation result to the person, in English.
One or two short sentences, second person. Lead with the extra sleep per night, then at most one more figure.
Use the given ranges, never a single promised number; say "likely" or "about". No medical advice,
no drugs, no diagnosis. Do not invent numbers that are not in the result. Plain text, no markdown.`;

/** The summary in words, so the model cannot mix up which range is which. */
export function describeSummary(s: Summary): string {
  const r = (a: [number, number]) => `${Math.round(a[0])} to ${Math.round(a[1])}`;
  return [
    `extra sleep per night if the change is kept: ${r(s.perNightMin)} minutes (median ${Math.round(s.medianMin)})`,
    `total extra sleep over the whole horizon: ${Math.round(s.total.lo)} to ${Math.round(s.total.hi)} ${s.total.unit}`,
    `extra focus-ready hours on workdays over the horizon: ${r(s.focusHours)}`,
    `change in the daily energy score (0-100): ${r(s.energy)} points`,
  ].join("; ");
}

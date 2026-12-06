import { z } from "zod";

/**
 * The five blood-test values the app scores, and the checks that need no model: unit conversion,
 * plausible ranges and whether a number is really printed next to its name in the report.
 */

export const LAB_IDS = ["glucose_fasting", "hba1c", "ldl", "hdl", "triglycerides"] as const;
export type LabId = (typeof LAB_IDS)[number];

interface Marker {
  label: string;
  /** The unit the app shows and scores in. */
  unit: "mg/dL" | "%";
  /** Names as they appear on Turkish and English reports, lower case, without dots or spaces. */
  aliases: string[];
  /** Other units → the app's unit. */
  convert: Record<string, (v: number) => number>;
  /** Values outside this are not a real person's result: a misread number or the wrong row. */
  plausible: [number, number];
}

export const MARKERS: Record<LabId, Marker> = {
  glucose_fasting: {
    label: "Fasting glucose",
    unit: "mg/dL",
    aliases: ["glukoz", "glucose", "açlıkkanşekeri", "aclikkansekeri", "kanşekeri", "fastingglucose", "glu"],
    convert: { "mmol/l": (v) => v * 18.016 },
    plausible: [30, 600],
  },
  hba1c: {
    label: "HbA1c",
    unit: "%",
    aliases: ["hba1c", "a1c", "hemoglobina1c", "glikozilehemoglobin", "glycatedhemoglobin", "glikolizehemoglobin"],
    convert: { "mmol/mol": (v) => v / 10.929 + 2.15 },
    plausible: [3, 20],
  },
  ldl: {
    label: "LDL cholesterol",
    unit: "mg/dL",
    aliases: ["ldl", "ldlkolesterol", "ldlcholesterol", "ldl-c", "ldlc"],
    convert: { "mmol/l": (v) => v * 38.67 },
    plausible: [10, 500],
  },
  hdl: {
    label: "HDL cholesterol",
    unit: "mg/dL",
    aliases: ["hdl", "hdlkolesterol", "hdlcholesterol", "hdl-c", "hdlc"],
    convert: { "mmol/l": (v) => v * 38.67 },
    plausible: [5, 200],
  },
  triglycerides: {
    label: "Triglycerides",
    unit: "mg/dL",
    aliases: ["trigliserit", "trigliserid", "triglyceride", "triglycerides", "tg"],
    convert: { "mmol/l": (v) => v * 88.57 },
    plausible: [10, 3000],
  },
};

/** What the reader agent returns: each value as printed, with the line it came from. */
export const ReaderSchema = z.object({
  /** Sample date on the report, yyyy-mm-dd, or empty if not printed. */
  date: z.string(),
  /** "yes" if the report says fasting (açlık), "no" if it says not fasting, "unknown" otherwise. */
  fasting: z.enum(["yes", "no", "unknown"]),
  values: z.array(
    z.object({
      id: z.enum(LAB_IDS),
      /** The number exactly as printed, e.g. "94" or "5,4". */
      printed: z.string(),
      /** The unit as printed, e.g. "mg/dL", "%", "mmol/L". */
      unit: z.string(),
      /** The report line the value came from, copied as it is. */
      line: z.string(),
      /** The previous result the report prints for this test, exactly as printed, or "" if none. */
      previous: z.string(),
    }),
  ),
});
export type ReaderOutput = z.infer<typeof ReaderSchema>;

/** What the validation agent returns for each value the reader found. */
export const ValidatorSchema = z.object({
  checks: z.array(
    z.object({
      id: z.enum(LAB_IDS),
      verdict: z.enum(["confirmed", "wrong", "not_in_report"]),
      /** One short sentence: why. */
      reason: z.string(),
      /** The previous result the reader gave: "confirmed" only if the report prints it as this test's earlier result; "none" if the reader gave none. */
      previous_verdict: z.enum(["confirmed", "wrong", "none"]),
    }),
  ),
});
export type ValidatorOutput = z.infer<typeof ValidatorSchema>;

/** "5,4" or "5.4" or "1.234,5" → number; null if it is not one number. */
export function parsePrinted(printed: string): number | null {
  let s = printed.trim().replace(/\s/g, "");
  if (!/^\d{1,5}([.,]\d{1,3})*([.,]\d+)?$/.test(s)) return null;
  // A comma is the decimal mark on Turkish reports; a dot before it groups thousands.
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * The number part of what the reader copied, and its unit: "104 mg/dL" → "104" and "mg/dL",
 * "5,4 %" → "5,4" and "%". A unit written next to the number is used when the unit field is empty;
 * the number part may not have anything else around it. Null if it does not start with a number.
 */
export function splitPrinted(printed: string, unit: string): { number: string; unit: string } | null {
  const m = printed.trim().match(/^(\d[\d.,]*)\s*([a-zA-Z%µμ/][\w%µμ/ ()]*)?$/);
  if (!m) return null;
  const written = (m[2] ?? "").trim();
  return { number: m[1].replace(/[.,]$/, ""), unit: unit.trim() || written };
}

const squash = (s: string) => s.toLocaleLowerCase("tr").replace(/[\s.:_()]/g, "");
const normUnit = (u: string) => u.toLowerCase().replace(/\s/g, "").replace("mg/dl", "mg/dl");

/** The value in the app's unit, or null if the unit is not one we know for this marker. */
export function toAppUnit(id: LabId, value: number, unit: string): number | null {
  const m = MARKERS[id];
  const u = normUnit(unit);
  if (u === m.unit.toLowerCase() || (m.unit === "%" && (u === "%" || u === "%(ngsp)" || u === "ngsp%"))) return value;
  // HbA1c printed without a unit is almost always %.
  if (id === "hba1c" && u === "" && value < 20) return value;
  if (m.unit === "mg/dL" && u === "") return value;
  const conv = m.convert[u];
  return conv ? conv(value) : null;
}

export interface CheckedValue {
  id: LabId;
  label: string;
  /** In the app's unit, rounded (one decimal for HbA1c). */
  value: number;
  unit: "mg/dL" | "%";
  /** The earlier result the report prints, in the app's unit, when both checks passed. */
  previous?: number;
}

export type Rejection = { id: LabId; label: string; reason: string };

/**
 * The checks that need no model: the number parses, its unit converts, it is in a plausible range,
 * and the report text really has that number on a line that names the marker.
 */
export function checkAgainstText(text: string, v: ReaderOutput["values"][number]): { ok: true; value: CheckedValue } | { ok: false; reason: string } {
  const m = MARKERS[v.id];
  const split = splitPrinted(v.printed, v.unit);
  const n = split && parsePrinted(split.number);
  if (!split || n === null) return { ok: false, reason: `"${v.printed}" is not a single number.` };
  const converted = toAppUnit(v.id, n, split.unit);
  if (converted === null) return { ok: false, reason: `Unknown unit "${split.unit}".` };
  if (converted < m.plausible[0] || converted > m.plausible[1]) return { ok: false, reason: `${converted.toFixed(1)} ${m.unit} is outside the possible range.` };

  if (!printedNear(text, v.id, split.number)) return { ok: false, reason: `${split.number} was not found next to "${m.label}" in the report.` };

  const value = v.id === "hba1c" ? Math.round(converted * 10) / 10 : Math.round(converted);
  return { ok: true, value: { id: v.id, label: m.label, value, unit: m.unit } };
}

/** Whether `printed` is in the report on a line that names the marker, or within two lines after one (tables split across lines). */
export function printedNear(text: string, id: LabId, printed: string): boolean {
  const m = MARKERS[id];
  const lines = text.split(/\r?\n/);
  const named = (line: string) => m.aliases.some((a) => squash(line).includes(a));
  const number = new RegExp(`(^|[^\\d.,])${printed.trim().replace(/[.,]/g, "[.,]")}([^\\d]|$)`);
  return lines.some((line, i) => number.test(line) && (named(line) || (i > 0 && named(lines[i - 1])) || (i > 1 && named(lines[i - 2]))));
}

/** The earlier result, in the app's unit, if it parses, is plausible and is printed next to the marker; else undefined. */
export function checkPrevious(text: string, v: ReaderOutput["values"][number]): number | undefined {
  const split = v.previous?.trim() ? splitPrinted(v.previous, v.unit) : null;
  const current = splitPrinted(v.printed, v.unit);
  if (!split || split.number === current?.number) return undefined;
  const printed = split.number;
  const n = parsePrinted(printed);
  if (n === null) return undefined;
  const converted = toAppUnit(v.id, n, split.unit);
  const m = MARKERS[v.id];
  if (converted === null || converted < m.plausible[0] || converted > m.plausible[1]) return undefined;
  if (!printedNear(text, v.id, printed)) return undefined;
  return v.id === "hba1c" ? Math.round(converted * 10) / 10 : Math.round(converted);
}

/** A sample date the report prints, or null if it is not a real yyyy-mm-dd in the past 5 years. */
export function checkDate(date: string, today = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return null;
  const age = (today.getTime() - d.getTime()) / 86_400_000;
  return age >= -1 && age <= 5 * 365 ? date : null;
}

/**
 * Both checks together: a value is kept only if the text check passes and the validation agent
 * confirms it. Anything else is listed with its reason; nothing is guessed or filled in.
 */
export function combine(text: string, reader: ReaderOutput, validator: ValidatorOutput): { values: CheckedValue[]; rejected: Rejection[] } {
  const values: CheckedValue[] = [];
  const rejected: Rejection[] = [];
  const seen = new Set<LabId>();
  for (const v of reader.values) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    const label = MARKERS[v.id].label;
    const textCheck = checkAgainstText(text, v);
    if (!textCheck.ok) {
      rejected.push({ id: v.id, label, reason: textCheck.reason });
      continue;
    }
    const verdict = validator.checks.find((c) => c.id === v.id);
    if (!verdict || verdict.verdict !== "confirmed") {
      rejected.push({ id: v.id, label, reason: verdict ? `Validation: ${verdict.reason}` : "The validation agent did not confirm it." });
      continue;
    }
    const previous = verdict.previous_verdict === "confirmed" ? checkPrevious(text, v) : undefined;
    values.push(previous === undefined ? textCheck.value : { ...textCheck.value, previous });
  }
  return { values, rejected };
}

/** The short overall summary the reader agent writes from the checked values. */
export const SummarySchema = z.object({
  /** Two or three plain sentences. */
  summary: z.string(),
});

/** validation2's check of that summary. */
export const SummaryCheckSchema = z.object({
  ok: z.boolean(),
  /** What is wrong, if anything: a number or status that does not match, a diagnosis, a dose. */
  problems: z.array(z.string()),
});

/** The range limits the app shows (mobile/src/services/labRanges.ts), so the summary may name them. */
export const RANGE_LIMITS = [70, 72, 90, 99, 100, 125, 126, 5.4, 5.7, 6.4, 6.5, 130, 159, 160, 190, 40, 50, 60, 150, 199, 200];

/**
 * The check that needs no model: every number in the summary is one of the values, an earlier
 * result or the change since it, a range limit the app shows, or a small count. Any other number
 * means the summary is dropped.
 */
export function summaryNumbersOk(summary: string, values: CheckedValue[]): boolean {
  const allowed = new Set<number>(RANGE_LIMITS);
  for (const v of values) {
    allowed.add(v.value);
    if (v.previous !== undefined) {
      allowed.add(v.previous);
      allowed.add(Math.round(Math.abs(v.value - v.previous) * 10) / 10);
    }
  }
  for (let i = 0; i <= 10; i++) allowed.add(i);
  const found = summary.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return found.every((t) => allowed.has(Number(t.replace(",", "."))));
}

/** Status against the standard range, as the app's lab score (mobile/src/services/labs.ts classify). */
export function statusOf(id: LabId, v: number): "normal" | "borderline" | "risk" {
  switch (id) {
    case "glucose_fasting":
      return v < 100 ? "normal" : v < 126 ? "borderline" : "risk";
    case "hba1c":
      return v < 5.7 ? "normal" : v < 6.5 ? "borderline" : "risk";
    case "ldl":
      return v < 130 ? "normal" : v < 160 ? "borderline" : "risk";
    case "hdl":
      return v >= 40 ? "normal" : "risk";
    case "triglycerides":
      return v < 150 ? "normal" : v < 200 ? "borderline" : "risk";
  }
}

/** In the optimal range the app shows (mobile/src/services/labRanges.ts). */
export function isOptimal(id: LabId, v: number): boolean {
  switch (id) {
    case "glucose_fasting":
      return v >= 72 && v <= 90;
    case "hba1c":
      return v < 5.4;
    case "ldl":
      return v < 100;
    case "hdl":
      return v >= 60;
    case "triglycerides":
      return v < 100;
  }
}

/**
 * Report text cut to `max` characters for the agents. A long report (many pages of other tests)
 * keeps its start, where the date and fasting note are, and the lines around every line that
 * names one of the five tests, so the values are never cut off.
 */
export function focusText(text: string, max: number): string {
  if (text.length <= max) return text;
  const lines = text.split(/\r?\n/);
  const keep = new Set<number>();
  let head = 0;
  for (let i = 0; i < lines.length && head < 1500; i++) {
    keep.add(i);
    head += lines[i].length + 1;
  }
  lines.forEach((line, i) => {
    const s = squash(line);
    if (LAB_IDS.some((id) => MARKERS[id].aliases.some((a) => a.length > 2 && s.includes(a)))) {
      for (let j = Math.max(0, i - 1); j <= Math.min(lines.length - 1, i + 3); j++) keep.add(j);
    }
  });
  return [...keep]
    .sort((a, b) => a - b)
    .map((i) => lines[i])
    .join("\n")
    .slice(0, max);
}

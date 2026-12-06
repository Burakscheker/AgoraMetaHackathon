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
}

export type Rejection = { id: LabId; label: string; reason: string };

/**
 * The checks that need no model: the number parses, its unit converts, it is in a plausible range,
 * and the report text really has that number on a line that names the marker.
 */
export function checkAgainstText(text: string, v: ReaderOutput["values"][number]): { ok: true; value: CheckedValue } | { ok: false; reason: string } {
  const m = MARKERS[v.id];
  const n = parsePrinted(v.printed);
  if (n === null) return { ok: false, reason: `"${v.printed}" is not a single number.` };
  const converted = toAppUnit(v.id, n, v.unit);
  if (converted === null) return { ok: false, reason: `Unknown unit "${v.unit}".` };
  if (converted < m.plausible[0] || converted > m.plausible[1]) return { ok: false, reason: `${converted.toFixed(1)} ${m.unit} is outside the possible range.` };

  const lines = text.split(/\r?\n/);
  const named = (line: string) => m.aliases.some((a) => squash(line).includes(a));
  const hasNumber = (line: string) => new RegExp(`(^|[^\\d.,])${v.printed.trim().replace(/[.,]/g, "[.,]")}([^\\d]|$)`).test(line);
  // The name and the number on the same line, or the number on the line right after the name (tables split across lines).
  const found = lines.some((line, i) => hasNumber(line) && (named(line) || (i > 0 && named(lines[i - 1])) || (i > 1 && named(lines[i - 2]))));
  if (!found) return { ok: false, reason: `${v.printed} was not found next to "${m.label}" in the report.` };

  const value = v.id === "hba1c" ? Math.round(converted * 10) / 10 : Math.round(converted);
  return { ok: true, value: { id: v.id, label: m.label, value, unit: m.unit } };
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
    values.push(textCheck.value);
  }
  return { values, rejected };
}

import { LAB_TESTS, type LabCategory, type LabImprovement, type LabTest, type LabValue, type ScoringConfig } from "./types.ts";
import { daysBetween } from "./util.ts";

/**
 * Category of one value against the general guideline thresholds (ADA, NCEP ATP III).
 * null when the value cannot be scored: not a positive number, or a fasting test taken after eating.
 */
export function labCategory(v: LabValue, cfg: ScoringConfig): LabCategory | null {
  if (!Number.isFinite(v.value) || v.value <= 0) return null;
  if (cfg.lab.requiresFasting.includes(v.test) && !v.fasting) return null;
  const t = cfg.lab.thresholds[v.test];
  if (t.direction === "higherIsBetter") return v.value < t.riskBelow ? "risk" : "normal";
  if (v.value < t.normalBelow) return "normal";
  if (v.value < t.riskFrom) return "borderline";
  return "risk";
}

function improved(previous: number, current: number, rule: LabImprovement): boolean {
  const eps = 1e-9;
  if ("absoluteDrop" in rule) return previous - current >= rule.absoluteDrop - eps;
  return previous > 0 && (previous - current) / previous >= rule.relativeDrop - eps;
}

export interface LabBonus {
  /** 0 to `lab.max`, never negative. */
  total: number;
  upload: number;
  values: number;
  improvement: number;
  /** The value each test was scored with. */
  current: Partial<Record<LabTest, LabValue>>;
}

/**
 * Optional lab bonus.
 * - Upload: once, if any value was taken within the validity window.
 * - Values: each test's newest scorable value in the window, by category.
 * - Improvement: a meaningful drop against the same test's earlier value, taken at least
 *   `minComparisonGapDays` and at most `maxComparisonAgeDays` before it.
 * Expired values simply stop counting. The protection rule and the gradual fade are applied by
 * the caller when the bonus changes (lab step).
 */
export function labBonus(values: LabValue[], today: string, cfg: ScoringConfig): LabBonus {
  const L = cfg.lab;
  const inWindow = (v: LabValue) => {
    const age = daysBetween(v.date, today);
    return age >= 0 && age <= L.validityDays;
  };

  const upload = values.some(inWindow) ? L.upload : 0;
  let points = 0;
  let improvements = 0;
  const current: Partial<Record<LabTest, LabValue>> = {};

  for (const test of LAB_TESTS) {
    const scorable = values
      .filter((v) => v.test === test && labCategory(v, cfg) !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
    const cur = scorable.find(inWindow);
    if (!cur) continue;
    current[test] = cur;
    points += L.points[labCategory(cur, cfg) ?? "risk"];

    const rule = L.improvement[test];
    if (!rule) continue;
    const previous = scorable.find((v) => {
      const gap = daysBetween(v.date, cur.date);
      return gap >= L.minComparisonGapDays && gap <= L.maxComparisonAgeDays;
    });
    if (previous && improved(previous.value, cur.value, rule)) improvements++;
  }

  const improvement = Math.min(L.maxImprovement, improvements * L.improvementPoints);
  return { total: Math.min(L.max, upload + points + improvement), upload, values: points, improvement, current };
}

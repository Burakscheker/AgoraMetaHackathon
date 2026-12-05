import { SURVEY_ITEMS, type ScoringConfig, type SurveyFractions } from "./types.ts";
import { clamp01 } from "./util.ts";

/** Lifestyle survey points: each item's fraction times its weight. */
export function surveyScore(f: SurveyFractions, cfg: ScoringConfig): number {
  let total = 0;
  for (const item of SURVEY_ITEMS) total += cfg.initial.survey[item] * clamp01(f[item]);
  return total;
}

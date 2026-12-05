import { bodyScore } from "./body.ts";
import { labBonus } from "./lab.ts";
import { surveyScore } from "./survey.ts";
import { tobaccoScore } from "./tobacco.ts";
import type { BodyInput, LabValue, ScoringConfig, SurveyFractions, TobaccoInput } from "./types.ts";
import { clamp, clamp01 } from "./util.ts";

export interface InitialInput {
  body: BodyInput;
  tobacco: TobaccoInput;
  survey: SurveyFractions;
  /** Optional lab values and the day to judge their age against (YYYY-MM-DD). */
  labs?: { values: LabValue[]; today: string };
}

export interface InitialScore {
  total: number;
  /** Server-side only: never sent to the client or to a model. */
  parts: { body: number; tobacco: number; survey: number; lab: number };
}

/** Starting score: body + tobacco + survey + optional lab bonus, capped at `initial.max`. */
export function initialScore(input: InitialInput, cfg: ScoringConfig): InitialScore {
  const parts = {
    body: bodyScore(input.body, cfg),
    tobacco: tobaccoScore(input.tobacco, cfg),
    survey: surveyScore(input.survey, cfg),
    lab: input.labs ? labBonus(input.labs.values, input.labs.today, cfg).total : 0,
  };
  const total = clamp(parts.body + parts.tobacco + parts.survey + parts.lab, 0, cfg.initial.max);
  return { total, parts };
}

/** Day close: `score = (1 − alpha) · yesterday + alpha · day`. Stored with decimals, shown rounded. */
export function nextScore(current: number, dayTotal: number, cfg: ScoringConfig): number {
  const a = clamp01(cfg.update.alpha);
  // Same as (1 − a)·current + a·day, but a day equal to the score leaves it exactly unchanged.
  return clamp(current + a * (dayTotal - current), 0, cfg.initial.max);
}

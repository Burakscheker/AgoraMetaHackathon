import { z } from "zod";
import { methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { BodySchema, DayInputSchema } from "@/lib/score-api";
import { dayScore, defaultTargets, loadScoringConfig, nextScore } from "@/lib/scoring";

const Body = z.object({
  /** The person's score before today; the app keeps it in their profile. */
  currentScore: z.number().min(0).max(1000),
  body: BodySchema,
  tobaccoBaselinePerDay: z.number().min(0).max(200),
  day: DayInputSchema,
});

/**
 * Closes a day: the day score from what was logged (missing items count as neutral) and the new
 * overall score, which moves a small step (alpha) towards it.
 */
export const POST = route(
  async ({ req }) => {
    const { currentScore, body, tobaccoBaselinePerDay, day } = await parseBody(req, Body, 20_000);
    const cfg = loadScoringConfig();
    const targets = defaultTargets(body, cfg);
    const result = dayScore(day, { currentScore, targets, tobaccoBaselinePerDay }, cfg);
    return Response.json({
      dayScore: result.total,
      items: result.items,
      score: nextScore(currentScore, result.total, cfg),
      max: cfg.initial.max,
    });
  },
  { limit: { bucket: "score", perMinute: 30 } },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

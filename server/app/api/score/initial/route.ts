import { z } from "zod";
import { methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { BodySchema, SurveyAnswersSchema, surveyFractions, TobaccoSchema } from "@/lib/score-api";
import { defaultTargets, initialScore, loadScoringConfig, tobaccoBaselinePerDay } from "@/lib/scoring";

const Body = z.object({ body: BodySchema, tobacco: TobaccoSchema, survey: SurveyAnswersSchema });

/**
 * Starting health score from the sign-up survey, plus the person's daily targets.
 * Only the total leaves the server; the parts and weights stay here.
 */
export const POST = route(
  async ({ req }) => {
    const input = await parseBody(req, Body, 10_000);
    const cfg = loadScoringConfig();
    const { total } = initialScore({ body: input.body, tobacco: input.tobacco, survey: surveyFractions(input.survey) }, cfg);
    return Response.json({
      score: total,
      max: cfg.initial.max,
      targets: defaultTargets(input.body, cfg),
      tobaccoBaselinePerDay: tobaccoBaselinePerDay(input.tobacco, cfg),
      configVersion: cfg.version,
    });
  },
  { limit: { bucket: "score", perMinute: 30 } },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

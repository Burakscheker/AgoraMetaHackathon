import { z } from "zod";
import { ApiError, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { BodySchema, DayInputSchema } from "@/lib/score-api";
import { defaultTargets, loadScoringConfig } from "@/lib/scoring";
import { HORIZONS, LEVERS, project } from "@/lib/scoring/project";

/** Fewer closed days than this and the spread would mean little. */
const MIN_DAYS = 3;

const Body = z.object({
  currentScore: z.number().min(0).max(1000),
  body: BodySchema,
  tobaccoBaselinePerDay: z.number().min(0).max(200),
  /** The inputs of the last closed days (DayDoc.input), up to 30. */
  days: z.array(DayInputSchema).max(30),
  lever: z.enum(LEVERS),
  horizon: z.union([z.literal(HORIZONS[0]), z.literal(HORIZONS[1]), z.literal(HORIZONS[2])]),
});

/**
 * Where the score goes if the recent days repeat, and where with one change (lib/scoring/project.ts).
 * Runs the real engine with the private weights; only score ranges leave the server.
 */
export const POST = route(
  async ({ req }) => {
    const { currentScore, body, tobaccoBaselinePerDay, days, lever, horizon } = await parseBody(req, Body, 200_000);
    if (days.length < MIN_DAYS) throw new ApiError(400, "TOO_FEW_DAYS", `A projection needs at least ${MIN_DAYS} closed days.`);
    const cfg = loadScoringConfig();
    const result = project({ currentScore, days, ctx: { targets: defaultTargets(body, cfg), tobaccoBaselinePerDay }, lever, horizon }, cfg);
    return Response.json({ ...result, max: cfg.initial.max, basedOnDays: days.length });
  },
  { limit: { bucket: "score", perMinute: 30 } },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

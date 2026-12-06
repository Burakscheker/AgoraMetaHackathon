import { z } from "zod";
import { parsePersonal, PersonalInput } from "@/lib/foods/personal";
import { lookupItems } from "@/lib/foods/service";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  foods: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        /** The unit and amount to value the food at; one default portion when left out. */
        unit: z.string().trim().min(1).max(20).optional(),
        amount: z.number().positive().max(1500).optional(),
      }),
    )
    .min(1)
    .max(4),
  /** The person's own foods and usual portions (lib/foods/personal.ts); used for this answer, not stored. */
  personal: PersonalInput,
});

/**
 * Food names → their values and where they come from: the same lookup the meal estimates use
 * (lib/foods/lookup.ts), for a part of the app that asks about a food directly. The person's own
 * foods are tried first, then the table, the caches, and last the calorie agent, so most calls never
 * reach a model; the limit is the model routes' all the same. Identifiers are removed from the names
 * before anything leaves the server, and nothing is stored.
 */
export const POST = route(
  async ({ req }) => {
    const body = await parseBody(req, Body, 30_000);
    const foods = body.foods.map((f) => ({ ...f, name: redact(f.name).slice(0, 60) }));
    return Response.json(await lookupItems(foods, parsePersonal(body.personal)));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

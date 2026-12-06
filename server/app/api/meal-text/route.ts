import { z } from "zod";
import { MealModelSchema } from "@/lib/foods/meal";
import { parsePersonal, PersonalInput, personalHints } from "@/lib/foods/personal";
import { estimateFromPicks } from "@/lib/foods/service";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { MEAL_TEXT_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  text: z.string().trim().min(1).max(500),
  /** The person's own foods and usual portions (lib/foods/personal.ts); used for this answer, not stored. */
  personal: PersonalInput,
});

/**
 * Typed meal ("chicken wrap and ayran for lunch") → foods and portions, valued from the food table exactly
 * like the photo estimate; foods the table lacks are looked up (lib/foods/lookup.ts: the person's own
 * foods, the caches, then the calorie agent), and every line is checked (lib/foods/checks.ts).
 * Identifiers are removed before the text goes to the model; nothing is stored.
 */
export const POST = route(
  async ({ req }) => {
    const body = await parseBody(req, Body, 30_000);
    const { text } = body;
    const personal = parsePersonal(body.personal);
    const hints = personalHints(personal);
    const { data, model } = await completeStructured({
      name: "meal_text",
      agent: "meal",
      schema: MealModelSchema,
      maxTokens: 700,
      messages: [
        { role: "system", content: MEAL_TEXT_SYSTEM_PROMPT },
        { role: "user", content: `${hints ? `${redact(hints)}\n\n` : ""}Meal:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    return Response.json(await estimateFromPicks(data, model, "text", personal));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

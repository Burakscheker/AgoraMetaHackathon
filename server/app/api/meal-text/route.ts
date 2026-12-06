import { z } from "zod";
import { researchUnknownFoods } from "@/lib/foods/agent";
import { buildMealEstimate, MealModelSchema } from "@/lib/foods/meal";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { MEAL_TEXT_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  text: z.string().trim().min(1).max(500),
});

/**
 * Typed meal ("chicken wrap and ayran for lunch") → foods and portions, valued from the food table exactly
 * like the photo estimate; foods the table lacks are looked up by the calorie agent (lib/foods/agent.ts).
 * Identifiers are removed before the text goes to the model; nothing is stored.
 */
export const POST = route(
  async ({ req }) => {
    const { text } = await parseBody(req, Body, 10_000);
    const { data, model } = await completeStructured({
      name: "meal_text",
      schema: MealModelSchema,
      maxTokens: 700,
      messages: [
        { role: "system", content: MEAL_TEXT_SYSTEM_PROMPT },
        { role: "user", content: `Meal:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    return Response.json(buildMealEstimate(data, model, "text", await researchUnknownFoods(data)));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

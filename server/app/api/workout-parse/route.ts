import { z } from "zod";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { completeStructured } from "@/lib/llm/structured";
import { redact } from "@/lib/privacy/redact";
import { normalizeWorkout, WORKOUT_SYSTEM_PROMPT, WorkoutModelSchema } from "@/lib/workout/parse";

const Body = z.object({
  text: z.string().trim().min(1).max(500),
});

/**
 * A chat message about a workout → kind, minutes, distance and intensity, checked for plausibility
 * (lib/workout/parse.ts); `workout` is null when the message is not about one. Identifiers are
 * removed before the text goes to the model; nothing is stored, the app saves it after Add.
 */
export const POST = route(
  async ({ req }) => {
    const { text } = await parseBody(req, Body, 10_000);
    const { data, model } = await completeStructured({
      name: "workout_parse",
      agent: "dayNote",
      schema: WorkoutModelSchema,
      maxTokens: 200,
      messages: [
        { role: "system", content: WORKOUT_SYSTEM_PROMPT },
        { role: "user", content: `Message:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    return Response.json({ workout: normalizeWorkout(data), model });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

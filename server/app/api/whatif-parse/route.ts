import { z } from "zod";
import { LLM_LIMIT, parseBody, preflight, route } from "@/lib/http";
import { completeStructured } from "@/lib/llm/structured";
import { redact } from "@/lib/privacy/redact";
import { applyParse, LeverSchema, PARSE_SYSTEM_PROMPT, ParseModelSchema } from "@/lib/whatif";

const Body = z.object({
  question: z.string().trim().min(1).max(300),
  current: LeverSchema,
});

/** "What if I stop coffee at 15:00 for a year?" → the lever the app's simulation runs with. */
export const POST = route(
  async ({ req }) => {
    const { question, current } = await parseBody(req, Body, 10_000);
    const { data } = await completeStructured({
      name: "whatif_parse",
      schema: ParseModelSchema,
      maxTokens: 200,
      messages: [
        { role: "system", content: PARSE_SYSTEM_PROMPT },
        { role: "user", content: `Current levers: ${JSON.stringify(current)}\nQuestion: ${redact(question)}` },
      ],
    });
    return Response.json(applyParse(current, data));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

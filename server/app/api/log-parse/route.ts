import { z } from "zod";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { LOG_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { LogModelSchema, normalizeLog } from "@/lib/log/normalize";
import { logTrace, reviewLog } from "@/lib/log/review";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  text: z.string().trim().min(1).max(1000),
  /** The person tracks tobacco: ask about cigarettes when the note does not mention them. */
  tracksTobacco: z.boolean().optional(),
});

/**
 * Free-text daily note → sleep, activity, water, tobacco and alcohol, plus questions for what is
 * missing or implausible, and each field's review in the write gate's terms (lib/log/review.ts).
 * Identifiers are removed before the text goes to the model; nothing is stored here, the app saves
 * the entry after the user confirms it.
 */
export const POST = route(
  async ({ req }) => {
    const { text, tracksTobacco = false } = await parseBody(req, Body, 20_000);
    const { data, model } = await completeStructured({
      name: "daily_log",
      agent: "dayNote",
      schema: LogModelSchema,
      maxTokens: 300,
      messages: [
        { role: "system", content: LOG_SYSTEM_PROMPT },
        { role: "user", content: `Daily note:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    const parse = normalizeLog(data, { tracksTobacco });
    const checks = reviewLog(data, parse);
    return Response.json({ ...parse, checks, tools: logTrace(checks, parse.questions), model });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

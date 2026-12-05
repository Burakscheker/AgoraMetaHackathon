import { z } from "zod";
import { LLM_LIMIT, parseBody, preflight, route } from "@/lib/http";
import { complete } from "@/lib/llm/client";
import { redact } from "@/lib/privacy/redact";
import { describeSummary, EXPLAIN_SYSTEM_PROMPT, SummarySchema } from "@/lib/whatif";

const Body = z.object({
  question: z.string().max(300).default(""),
  summary: SummarySchema,
});

/** One or two sentences on a simulation result, in ranges. The numbers come from the app's engine. */
export const POST = route(
  async ({ req }) => {
    const { question, summary } = await parseBody(req, Body, 10_000);
    const { text } = await complete({
      maxTokens: 160,
      messages: [
        { role: "system", content: EXPLAIN_SYSTEM_PROMPT },
        { role: "user", content: `Question: ${redact(question)}\nResult: ${describeSummary(summary)}` },
      ],
    });
    return Response.json({ text: text.replace(/\s+/g, " ").slice(0, 500) });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

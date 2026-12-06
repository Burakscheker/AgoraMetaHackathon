import { z } from "zod";
import { ChatModelSchema, normalizeChat } from "@/lib/chat/reply";
import { LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { CHAT_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  text: z.string().trim().min(1).max(500),
});

/**
 * A chat message → what it is (a meal, a sleep or water entry, a workout, a question about the score,
 * small talk, a medical question, or something off topic), with a short reply for small talk only.
 * Identifiers are removed before the text goes to the model; nothing is stored.
 */
export const POST = route(
  async ({ req }) => {
    const { text } = await parseBody(req, Body, 10_000);
    const { data, model } = await completeStructured({
      name: "chat_reply",
      agent: "router",
      schema: ChatModelSchema,
      maxTokens: 250,
      messages: [
        { role: "system", content: CHAT_SYSTEM_PROMPT },
        { role: "user", content: `Message:\n"""\n${redact(text).replace(/"""/g, '"')}\n"""` },
      ],
    });
    return Response.json({ ...normalizeChat(data), model });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

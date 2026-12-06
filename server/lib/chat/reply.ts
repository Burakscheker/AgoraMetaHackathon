import { z } from "zod";

/**
 * What a chat message is, for the app to act on (mobile/src/features/chat/assistant.ts). The model
 * only classifies, and writes a reply for small talk alone; refusals and every other answer are the
 * app's own fixed texts, so a request for a recipe or for code gets no model-written answer at all.
 */

export const CHAT_INTENTS = ["food", "manual", "exercise", "score", "chat", "medical", "unclear", "off_topic"] as const;
export type ChatIntent = (typeof CHAT_INTENTS)[number];

export const ChatModelSchema = z.object({
  intent: z.enum(CHAT_INTENTS),
  mentionsManual: z.boolean().describe("true when intent is food and the message also reports sleep, water, steps, cigarettes or alcohol"),
  reply: z.string().nullable().describe("Only when intent is chat: at most two short sentences in English; null otherwise"),
});
export type ChatModelOutput = z.infer<typeof ChatModelSchema>;

export interface ChatReply {
  intent: ChatIntent;
  mentionsManual: boolean;
  reply: string | null;
}

export const MAX_REPLY_CHARS = 280;

/** Signs that a "small talk" reply turned into something else: code, markup, a numbered recipe. */
const NOT_SMALL_TALK = /```|<\/?[a-z][^>]*>|\b(def|function|import|return|console|print)\b|=>|^\s*\d+[.)]\s/im;

/**
 * The model's answer as the app gets it. A reply is kept only for small talk, and only while it stays
 * small talk: a long one, or one that carries code or a list, makes the message off topic instead.
 */
export function normalizeChat(raw: ChatModelOutput): ChatReply {
  if (raw.intent === "chat") {
    const reply = (raw.reply ?? "").replace(/\s+/g, " ").trim();
    if (!reply || reply.length > MAX_REPLY_CHARS || NOT_SMALL_TALK.test(raw.reply ?? "")) {
      return { intent: "off_topic", mentionsManual: false, reply: null };
    }
    return { intent: "chat", mentionsManual: false, reply };
  }
  return { intent: raw.intent, mentionsManual: raw.intent === "food" && raw.mentionsManual, reply: null };
}

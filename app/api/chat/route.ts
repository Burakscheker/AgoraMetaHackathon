import { complete, errorResponse, type LLMMessage } from "@/lib/llm";
import { bunnySystemPrompt } from "@/lib/prompts";
import { badRequest, ChatRequest } from "@/lib/requests";
import { BUNNY_NAME } from "@/lib/types";

/** The bunny's next reply, written by the model in character. */
export async function POST(req: Request) {
  const parsed = ChatRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const { profile, messages, hint } = parsed.data;

  const llmMessages: LLMMessage[] = [
    { role: "system", content: bunnySystemPrompt(profile, hint) },
    ...messages.map<LLMMessage>((m) => ({
      role: m.role === "child" ? "user" : "assistant",
      content: m.text,
    })),
  ];

  try {
    const raw = await complete({ messages: llmMessages, temperature: 0.8, maxTokens: 300 });
    return Response.json({ reply: cleanReply(raw) });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Drop a leading "Rabit:" label or wrapping quotes the model sometimes adds. */
function cleanReply(text: string): string {
  return text
    .replace(new RegExp(`^\\s*\\**${BUNNY_NAME}\\**\\s*:\\s*`, "i"), "")
    .replace(/^["“]([\s\S]*)["”]$/, "$1")
    .trim();
}

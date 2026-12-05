import "server-only";
import type { ApiError } from "./types";

/**
 * OpenAI-compatible chat providers. The target is Meta Muse Glimmer on OpenRouter;
 * for the MVP a Groq key also works and runs Meta Llama there.
 */
const PROVIDERS = {
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    models: ["meta/muse-glimmer-30b"],
    keyHint: "sk-or-",
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    // Tried in order; the first one the account can use is remembered.
    models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    keyHint: "gsk_",
  },
} as const;
type ProviderName = keyof typeof PROVIDERS;

/** Read on every call so edits to .env.local apply without a restart. */
export function resolveProvider() {
  const key = process.env.LLM_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY || "";
  const configured = process.env.LLM_PROVIDER as ProviderName | undefined;
  const name: ProviderName =
    configured && configured in PROVIDERS ? configured : key.startsWith("gsk_") ? "groq" : "openrouter";
  const provider = PROVIDERS[name];
  const models: readonly string[] = process.env.LLM_MODEL ? [process.env.LLM_MODEL] : provider.models;
  const model = workingModel[name] && models.includes(workingModel[name]!) ? workingModel[name]! : models[0];
  return { name, key, url: provider.url, keyHint: provider.keyHint, model, models };
}

/** Model that last answered successfully, per provider. */
const workingModel: Partial<Record<ProviderName, string>> = {};

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class LLMError extends Error {
  constructor(
    message: string,
    public code: ApiError["code"],
    public status = 502,
  ) {
    super(message);
  }
}

type ResponseFormat =
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: { name: string; strict: boolean; schema: Record<string, unknown> } };

interface CompletionOptions {
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormat?: ResponseFormat;
  timeoutMs?: number;
}

/** One chat completion against the configured provider. Returns the text content. */
export async function complete(opts: CompletionOptions): Promise<string> {
  const provider = resolveProvider();
  const candidates = [provider.model, ...provider.models.filter((m) => m !== provider.model)];
  let lastError: unknown;
  for (const model of candidates) {
    try {
      const text = await completeWith(model, opts);
      workingModel[provider.name] = model;
      return text;
    } catch (err) {
      lastError = err;
      if (!(err instanceof LLMError && err.status === 404)) throw err;
      console.warn(`[llm] model ${model} not available, trying the next one`);
    }
  }
  throw lastError;
}

async function completeWith(
  model: string,
  { messages, temperature = 0.7, maxTokens = 400, responseFormat, timeoutMs = 30_000 }: CompletionOptions,
): Promise<string> {
  const { name, key, url, keyHint } = resolveProvider();
  if (!key) {
    throw new LLMError("API anahtarı tanımlı değil (.env.local içinde OPENROUTER_API_KEY).", "NO_API_KEY", 500);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "Rabit",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        // Reasoning models spend output tokens on thinking first: keep it short and leave room for the answer.
        max_tokens: isReasoningModel(model) ? maxTokens + 1500 : maxTokens,
        ...(isReasoningModel(model) ? { reasoning_effort: "low" } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new LLMError("Model zamanında yanıt vermedi.", "TIMEOUT", 504);
    }
    throw new LLMError(`${name} sunucusuna bağlanılamadı.`, "UPSTREAM", 502);
  }

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
    error?: { message?: string };
  } | null;

  if (!res.ok) {
    if (res.status === 401) {
      throw new LLMError(
        `API anahtarı reddedildi (${name}). Anahtarın ${keyHint} ile başladığından ve geçerli olduğundan emin olun.`,
        "NO_API_KEY",
        500,
      );
    }
    const detail = body?.error?.message ?? res.statusText;
    throw new LLMError(`${name} hatası (${res.status}): ${detail}`, "UPSTREAM", res.status >= 500 ? 502 : res.status);
  }
  if (body?.error) {
    throw new LLMError(`${name} hatası: ${body.error.message ?? "bilinmiyor"}`, "UPSTREAM");
  }

  const content = stripThinking(body?.choices?.[0]?.message?.content ?? "");
  if (!content) throw new LLMError("Model boş yanıt döndürdü.", "BAD_OUTPUT");
  return content;
}

function isReasoningModel(model: string): boolean {
  return model.startsWith("openai/gpt-oss");
}

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

/** Pull the first JSON object out of a reply that may carry code fences or prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new LLMError("Yanıtta JSON bulunamadı.", "BAD_OUTPUT");
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    throw new LLMError("Yanıttaki JSON çözümlenemedi.", "BAD_OUTPUT");
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof LLMError) {
    console.error(`[llm] ${err.code}: ${err.message}`);
    return Response.json({ error: err.message, code: err.code } satisfies ApiError, { status: err.status });
  }
  console.error("[llm] unexpected", err);
  return Response.json({ error: "Beklenmeyen bir hata oluştu.", code: "UPSTREAM" } satisfies ApiError, { status: 500 });
}

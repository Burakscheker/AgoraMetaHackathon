import "server-only";

/**
 * OpenAI-compatible chat providers. The production target is Meta Muse Glimmer on OpenRouter;
 * a Groq key also works for development and runs open models there. Keys and model names stay
 * on the server.
 */
const PROVIDERS = {
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    text: ["meta/muse-glimmer-30b"],
    vision: ["meta/muse-glimmer-30b"],
    keyHint: "sk-or-",
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    // Tried in order; the first one the account can use is remembered.
    text: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    // Llama 4 vision models were not offered to our key in December 2026; kept as fallbacks.
    vision: ["qwen/qwen3.8-27b", "meta-llama/llama-4-scout-17b-16e-instruct", "meta-llama/llama-4-maverick-17b-128e-instruct"],
    keyHint: "gsk_",
  },
} as const;
type ProviderName = keyof typeof PROVIDERS;
export type ModelKind = "text" | "vision";

/** Model that last answered, per provider and kind. */
const workingModel = new Map<string, string>();

/** Read on every call so edits to .env.local apply without a restart. */
export function resolveProvider(kind: ModelKind, apiKey?: string) {
  // An agent with its own key (apiKey) uses it; everything else shares the server's key.
  const key = apiKey || process.env.LLM_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY || "";
  const configured = process.env.LLM_PROVIDER;
  const name: ProviderName =
    configured && configured in PROVIDERS ? (configured as ProviderName) : key.startsWith("gsk_") ? "groq" : "openrouter";
  const provider = PROVIDERS[name];
  const override = kind === "vision" ? process.env.LLM_VISION_MODEL : process.env.LLM_MODEL;
  const models: readonly string[] = override ? [override] : provider[kind];
  const remembered = workingModel.get(`${name}:${kind}`);
  const model = remembered && models.includes(remembered) ? remembered : models[0];
  return { name, key, url: provider.url, keyHint: provider.keyHint, model, models };
}
type Provider = ReturnType<typeof resolveProvider>;

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type LLMMessage =
  | { role: "system" | "user"; content: string | ContentPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** A tool the model may call: a function this server runs, or a provider's built-in one. */
export type ToolSpec =
  | { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }
  /** Groq's web search for gpt-oss models: searched and read at Groq within the same call. */
  | { type: "browser_search" };

/** Whether the configured provider can search the web itself (Groq's browser_search). */
export const canSearchWeb = () => resolveProvider("text").name === "groq";

export type LLMErrorCode = "NO_API_KEY" | "UPSTREAM" | "TIMEOUT" | "BAD_OUTPUT";

export class LLMError extends Error {
  readonly code: LLMErrorCode;
  readonly status: number;
  /** The model does not exist or was retired: try the next one. */
  readonly modelUnavailable: boolean;

  constructor(message: string, code: LLMErrorCode, status = 502, modelUnavailable = false) {
    super(message);
    this.name = "LLMError";
    this.code = code;
    this.status = status;
    this.modelUnavailable = modelUnavailable;
  }
}

export type ResponseFormat =
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: { name: string; strict: boolean; schema: Record<string, unknown> } };

export interface CompletionOptions {
  messages: LLMMessage[];
  kind?: ModelKind;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: ResponseFormat;
  timeoutMs?: number;
  /** A key for this call only (an agent with its own key); otherwise the server's key. */
  apiKey?: string;
}

/**
 * One chat completion. Falls through to the next model when one is not available, or when its
 * minute's tokens are used up: free tiers count them per model, so another model can still answer.
 */
export async function complete(opts: CompletionOptions): Promise<{ text: string; model: string }> {
  const kind = opts.kind ?? "text";
  const provider = resolveProvider(kind, opts.apiKey);
  const candidates = [provider.model, ...provider.models.filter((m) => m !== provider.model)];
  let lastError: unknown;
  /** The first rate limit: reported if no model answers, since it says to wait rather than that nothing works. */
  let busyError: LLMError | null = null;
  for (const model of candidates) {
    try {
      const text = await completeWith(provider, model, opts);
      // A stand-in for a busy minute is not remembered as the model to use.
      if (!busyError) workingModel.set(`${provider.name}:${kind}`, model);
      return { text, model };
    } catch (err) {
      lastError = err;
      const busy = err instanceof LLMError && err.status === 429;
      if (busy) busyError ??= err;
      if (!(err instanceof LLMError && (err.modelUnavailable || busy))) throw err;
      console.warn(`[llm] model ${model} is ${busy ? "busy (rate limit)" : "not available"}, trying the next one`);
    }
  }
  throw busyError ?? lastError;
}

async function completeWith(
  provider: Provider,
  model: string,
  { messages, temperature = 0.2, maxTokens = 800, responseFormat, timeoutMs = 45_000 }: CompletionOptions,
): Promise<string> {
  const message = await send(provider, model, timeoutMs, {
    messages,
    temperature,
    ...tokenBudget(model, maxTokens),
    ...(responseFormat ? { response_format: responseFormat } : {}),
  });
  const content = stripThinking(message.content ?? "");
  if (!content) throw new LLMError(`${model} returned an empty answer.`, "BAD_OUTPUT");
  return content;
}

export type ReasoningEffort = "low" | "medium" | "high";

/** Reasoning models spend output tokens on thinking first: keep it short and leave room for the answer. */
function tokenBudget(model: string, maxTokens: number, effort: ReasoningEffort = "low") {
  return isReasoningModel(model) ? { max_tokens: maxTokens + (effort === "low" ? 1500 : 3000), reasoning_effort: effort } : { max_tokens: maxTokens };
}

interface AnswerMessage {
  content?: string | null;
  tool_calls?: ToolCall[];
  /** Built-in tools the provider ran during the call (Groq). */
  executed_tools?: { type?: string }[];
  /** Tokens the call used, from the response's usage (added by send). */
  totalTokens?: number;
}

/** One request to the provider; every failure becomes an LLMError. */
async function send(provider: Provider, model: string, timeoutMs: number, payload: Record<string, unknown>): Promise<AnswerMessage> {
  const { name, key, url, keyHint } = provider;
  if (!key) throw new LLMError("No API key: set OPENROUTER_API_KEY (or LLM_API_KEY) in .env.local.", "NO_API_KEY", 503);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // Header values must be ASCII.
        "X-Title": "Agora Health",
      },
      body: JSON.stringify({ model, ...payload }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new LLMError(`${name} did not answer within ${timeoutMs} ms.`, "TIMEOUT", 504);
    }
    throw new LLMError(`Could not reach ${name}.`, "UPSTREAM", 502);
  }

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: AnswerMessage }[];
    usage?: { total_tokens?: number };
    error?: { message?: string; code?: string };
  } | null;

  if (!res.ok) {
    if (res.status === 401) {
      throw new LLMError(`${name} rejected the API key; it should start with ${keyHint}.`, "NO_API_KEY", 503);
    }
    const errCode = body?.error?.code ?? "";
    const unavailable = res.status === 404 || errCode === "model_not_found" || errCode === "model_decommissioned";
    const detail = body?.error?.message ?? res.statusText;
    throw new LLMError(`${name} ${res.status} for ${model}: ${detail}`, "UPSTREAM", res.status, unavailable);
  }
  if (body?.error) throw new LLMError(`${name} error for ${model}: ${body.error.message ?? "unknown"}`, "UPSTREAM");
  return { ...body?.choices?.[0]?.message, totalTokens: body?.usage?.total_tokens };
}

export interface ToolTurn {
  /** What the model wrote besides its tool calls; may be empty. */
  content: string;
  toolCalls: ToolCall[];
  /** Built-in tools the provider ran in this call, e.g. "browser_search". */
  executed: string[];
  model: string;
  tokens: number;
}

/**
 * One step of a conversation with tools: the model answers, calls tools, or both. Tool calls run in
 * the caller (llm/agent.ts). JSON mode cannot be combined with tools, so answers come as tool arguments.
 */
export async function completeWithTools(opts: {
  messages: LLMMessage[];
  tools: ToolSpec[];
  /**
   * Tried in order: the next one when a model is not available or its minute's tokens are used up
   * (free tiers count them per model). Default: the provider's text models.
   */
  models?: readonly string[];
  maxTokens?: number;
  /** For reasoning models; "low" unless the step needs judgment more than speed. */
  reasoningEffort?: ReasoningEffort;
  timeoutMs?: number;
  /** A key for this call only (an agent with its own key); otherwise the server's key. */
  apiKey?: string;
}): Promise<ToolTurn> {
  const provider = resolveProvider("text", opts.apiKey);
  const candidates = opts.models?.length ? opts.models : [provider.model, ...provider.models.filter((m) => m !== provider.model)];
  let lastError: unknown;
  for (const [i, model] of candidates.entries()) {
    try {
      const message = await send(provider, model, opts.timeoutMs ?? 30_000, {
        messages: opts.messages,
        tools: opts.tools,
        tool_choice: "auto",
        temperature: 0.1,
        ...tokenBudget(model, opts.maxTokens ?? 1200, opts.reasoningEffort),
      });
      return {
        content: stripThinking(message.content ?? ""),
        toolCalls: message.tool_calls ?? [],
        executed: (message.executed_tools ?? []).map((t) => t.type ?? "tool"),
        model,
        tokens: message.totalTokens ?? 0,
      };
    } catch (err) {
      lastError = err;
      const busy = err instanceof LLMError && err.status === 429;
      if (!(err instanceof LLMError && (err.modelUnavailable || busy)) || i === candidates.length - 1) throw err;
      console.warn(`[llm] model ${model} is ${busy ? "busy (rate limit)" : "not available"}, trying the next one`);
    }
  }
  throw lastError;
}

function isReasoningModel(model: string): boolean {
  return model.startsWith("openai/gpt-oss");
}

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

/** The first JSON object in a reply that may carry code fences or prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new LLMError("No JSON object in the answer.", "BAD_OUTPUT");
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    throw new LLMError("The JSON in the answer does not parse.", "BAD_OUTPUT");
  }
}

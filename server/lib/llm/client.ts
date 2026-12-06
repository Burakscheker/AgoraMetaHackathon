import "server-only";
import { modelsFor, type AgentRole } from "./models.ts";

export type { AgentRole } from "./models.ts";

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

/**
 * Read on every call so edits to .env.local apply without a restart. With OPENROUTER_API_KEY set, every
 * agent uses that one key and the models of its role (models.ts); a per-agent key is then ignored.
 */
export function resolveProvider(kind: ModelKind, apiKey?: string, role?: AgentRole) {
  const shared = process.env.OPENROUTER_API_KEY?.trim();
  const key = shared || apiKey || process.env.LLM_API_KEY || process.env.GROQ_API_KEY || "";
  const configured = process.env.LLM_PROVIDER;
  const name: ProviderName =
    configured && configured in PROVIDERS ? (configured as ProviderName) : key.startsWith("gsk_") ? "groq" : "openrouter";
  const provider = PROVIDERS[name];
  const agent: AgentRole = role ?? (kind === "vision" ? "vision" : "router");
  const override = kind === "vision" ? process.env.LLM_VISION_MODEL : process.env.LLM_MODEL;
  const models: readonly string[] = name === "openrouter" ? modelsFor(agent) : override ? [override] : provider[kind];
  const remembered = workingModel.get(`${name}:${kind}`);
  const model = name === "openrouter" ? models[0] : remembered && models.includes(remembered) ? remembered : models[0];
  return { name, key, url: provider.url, keyHint: provider.keyHint, model, models, agent };
}
type Provider = ReturnType<typeof resolveProvider>;

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  /** A PDF as a data URL (OpenRouter); Muse Spark reads scanned pages itself. */
  | { type: "file"; file: { filename: string; file_data: string } };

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
  /** Which agent is calling: picks the models (models.ts) and names the call in the log. */
  agent?: AgentRole;
}

/** Retries of one model after a timeout, a 429 or a 5xx, with exponential backoff; then the fallback model. */
const MAX_RETRIES = 2;
const BACKOFF_MS = 400;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Worth trying the same model again: a timeout, the network, a rate limit or the provider's own failure. */
function retryable(err: unknown): boolean {
  return err instanceof LLMError && !err.modelUnavailable && (err.code === "TIMEOUT" || err.status === 429 || err.status >= 500);
}

/** Worth moving to the next model: the same failures, or a model that is gone. */
function tryNext(err: unknown): boolean {
  return err instanceof LLMError && (err.modelUnavailable || retryable(err));
}

/**
 * Runs `attempt` on each candidate model in turn: each one up to MAX_RETRIES more times with backoff,
 * within `timeoutMs` for the whole call. A bad request or a bad key fails at once.
 */
async function withRetries<T>(candidates: readonly string[], timeoutMs: number, attempt: (model: string, timeoutMs: number) => Promise<T>) {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  for (const [i, model] of candidates.entries()) {
    const isLast = i === candidates.length - 1;
    for (let retry = 0; retry <= MAX_RETRIES; retry++) {
      const left = deadline - Date.now();
      // The primary leaves at least a third of the time for the fallback.
      const budget = isLast ? left : Math.max(1000, Math.round(left * (retry === 0 ? 0.6 : 0.5)));
      if (left < 1000) throw lastError ?? new LLMError("Out of time before the model answered.", "TIMEOUT", 504);
      try {
        return { value: await attempt(model, budget), model };
      } catch (err) {
        lastError = err;
        if (!tryNext(err)) throw err;
        if (!retryable(err) || retry === MAX_RETRIES) break;
        const wait = BACKOFF_MS * 2 ** retry;
        if (deadline - Date.now() < wait + 1500) break;
        await sleep(wait);
      }
    }
    if (!isLast) console.warn(`[llm] ${model} failed (${lastError instanceof Error ? lastError.message.slice(0, 120) : "error"}); trying ${candidates[i + 1]}`);
  }
  throw lastError;
}

/** One chat completion, with retries and the role's fallback model. */
export async function complete(opts: CompletionOptions): Promise<{ text: string; model: string }> {
  const kind = opts.kind ?? "text";
  const provider = resolveProvider(kind, opts.apiKey, opts.agent);
  const candidates = [provider.model, ...provider.models.filter((m) => m !== provider.model)];
  const { value, model } = await withRetries(candidates, opts.timeoutMs ?? 45_000, (m, t) => completeWith(provider, m, { ...opts, timeoutMs: t }));
  workingModel.set(`${provider.name}:${kind}`, model);
  return { text: value, model };
}

async function completeWith(
  provider: Provider,
  model: string,
  { messages, temperature = 0.2, maxTokens = 800, responseFormat, timeoutMs = 45_000 }: CompletionOptions,
): Promise<string> {
  const message = await send(provider, model, timeoutMs, {
    messages,
    temperature,
    ...tokenBudget(provider, model, maxTokens),
    ...(responseFormat ? { response_format: responseFormat } : {}),
  });
  const content = stripThinking(message.content ?? "");
  if (!content) throw new LLMError(`${model} returned an empty answer.`, "BAD_OUTPUT");
  return content;
}

export type ReasoningEffort = "low" | "medium" | "high";

/**
 * Reasoning models spend output tokens on thinking first: keep it short and leave room for the answer.
 * Muse models always reason (it cannot be turned off) and "minimal" made Ember loop, so "low".
 */
function tokenBudget(provider: Provider, model: string, maxTokens: number, effort: ReasoningEffort = "low") {
  const extra = effort === "low" ? 1500 : 3000;
  if (provider.name === "openrouter") return { max_tokens: maxTokens + extra, reasoning: { effort, exclude: true } };
  return isReasoningModel(model) ? { max_tokens: maxTokens + extra, reasoning_effort: effort } : { max_tokens: maxTokens };
}

interface AnswerMessage {
  content?: string | null;
  tool_calls?: ToolCall[];
  /** Built-in tools the provider ran during the call (Groq). */
  executed_tools?: { type?: string }[];
  /** Tokens the call used, from the response's usage (added by send). */
  totalTokens?: number;
}

/** One logged call: metadata only, never the prompt or the answer (they can hold health data). */
export interface UsageRecord {
  agent: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  /** USD, from OpenRouter's usage.cost. */
  cost: number;
  ms: number;
  ok: boolean;
  status?: number;
}

/** The last calls, for the test script and /api/health; kept in memory only. */
const usageLog: UsageRecord[] = [];
export const recentUsage = (): readonly UsageRecord[] => usageLog;
export function clearUsage() {
  usageLog.length = 0;
}

function record(r: UsageRecord) {
  usageLog.push(r);
  if (usageLog.length > 500) usageLog.shift();
  console.info(
    `[llm] agent=${r.agent} model=${r.model} ok=${r.ok}${r.status ? ` status=${r.status}` : ""} tokens=${r.promptTokens}+${r.completionTokens} (reasoning ${r.reasoningTokens}) cost=$${r.cost.toFixed(6)} ms=${r.ms}`,
  );
}

/** One request to the provider; every failure becomes an LLMError. */
async function send(provider: Provider, model: string, timeoutMs: number, payload: Record<string, unknown>): Promise<AnswerMessage> {
  const { name, key, url, keyHint, agent } = provider;
  if (!key) throw new LLMError("No API key: set OPENROUTER_API_KEY in .env.local.", "NO_API_KEY", 503);

  const started = Date.now();
  const fail = (err: LLMError): never => {
    record({ agent, model, promptTokens: 0, completionTokens: 0, reasoningTokens: 0, cost: 0, ms: Date.now() - started, ok: false, status: err.status });
    throw err;
  };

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
      body: JSON.stringify({ model, ...payload, ...(name === "openrouter" ? { usage: { include: true } } : {}) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return fail(new LLMError(`${name} did not answer within ${timeoutMs} ms.`, "TIMEOUT", 504));
    }
    return fail(new LLMError(`Could not reach ${name}.`, "UPSTREAM", 502));
  }

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: AnswerMessage }[];
    usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number; cost?: number; completion_tokens_details?: { reasoning_tokens?: number } };
    error?: { message?: string; code?: string | number };
  } | null;

  if (!res.ok) {
    if (res.status === 401) {
      return fail(new LLMError(`${name} rejected the API key; it should start with ${keyHint}.`, "NO_API_KEY", 503));
    }
    const errCode = String(body?.error?.code ?? "");
    const unavailable = res.status === 404 || errCode === "model_not_found" || errCode === "model_decommissioned";
    const detail = body?.error?.message ?? res.statusText;
    return fail(new LLMError(`${name} ${res.status} for ${model}: ${detail}`, "UPSTREAM", res.status, unavailable));
  }
  // OpenRouter can answer 200 with an error from the upstream provider: treat it as a 502.
  if (body?.error) return fail(new LLMError(`${name} error for ${model}: ${body.error.message ?? "unknown"}`, "UPSTREAM", 502));
  const u = body?.usage;
  record({
    agent,
    model,
    promptTokens: u?.prompt_tokens ?? 0,
    completionTokens: u?.completion_tokens ?? 0,
    reasoningTokens: u?.completion_tokens_details?.reasoning_tokens ?? 0,
    cost: u?.cost ?? 0,
    ms: Date.now() - started,
    ok: true,
  });
  return { ...body?.choices?.[0]?.message, totalTokens: u?.total_tokens };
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
  /** Tried in order. Default: the agent's models (models.ts), or the provider's text models. */
  models?: readonly string[];
  maxTokens?: number;
  /** For reasoning models; "low" unless the step needs judgment more than speed. */
  reasoningEffort?: ReasoningEffort;
  timeoutMs?: number;
  /** A key for this call only (an agent with its own key); otherwise the server's key. */
  apiKey?: string;
  agent?: AgentRole;
}): Promise<ToolTurn> {
  const provider = resolveProvider("text", opts.apiKey, opts.agent);
  const candidates = opts.models?.length ? opts.models : [provider.model, ...provider.models.filter((m) => m !== provider.model)];
  const { value: message, model } = await withRetries(candidates, opts.timeoutMs ?? 30_000, (m, t) =>
    send(provider, m, t, {
      messages: opts.messages,
      tools: opts.tools,
      tool_choice: "auto",
      temperature: 0.1,
      ...tokenBudget(provider, m, opts.maxTokens ?? 1200, opts.reasoningEffort),
    }),
  );
  return {
    content: stripThinking(message.content ?? ""),
    toolCalls: message.tool_calls ?? [],
    executed: (message.executed_tools ?? []).map((t) => t.type ?? "tool"),
    model,
    tokens: message.totalTokens ?? 0,
  };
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

import "server-only";
import { completeWithTools, LLMError, type AgentRole, type LLMMessage, type ReasoningEffort, type ToolSpec, type ToolTurn } from "./client.ts";

/** A function the model may call; it runs on this server and its result goes back to the model as JSON. */
export interface AgentTool {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  parameters: Record<string, unknown>;
  run(args: Record<string, unknown>): Promise<unknown>;
}

/** The tool that ends the run: its arguments are the answer, checked by `parse` (null sends the model back to fix them). */
export interface FinishTool<T> {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  parse(args: unknown): T | null;
}

export interface AgentRun<T> {
  answer: T | null;
  model: string | null;
  /** Every tool used, in order, built-in ones included: for the server log. */
  trace: string[];
  /** Tokens all steps used (free tiers limit them per minute). */
  tokens: number;
}

/** A tool result is cut here: page text or a long product list would eat the provider's token budget. */
const MAX_RESULT_CHARS = 3000;

const asSpec = (t: { name: string; description: string; parameters: Record<string, unknown> }): ToolSpec => ({
  type: "function",
  function: { name: t.name, description: t.description, parameters: t.parameters },
});

/**
 * One step, tried again when the provider rejects the model's own output: Groq answers 400 when a
 * model writes tool arguments that are not JSON, which the next try usually gets right.
 */
async function takeStep(args: Parameters<typeof completeWithTools>[0], deadline: number): Promise<ToolTurn> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await completeWithTools({ ...args, timeoutMs: Math.max(1000, deadline - Date.now()) });
    } catch (err) {
      // "Failed to parse tool call arguments as JSON", "Parsing failed", "Tool call validation failed".
      const badOutput = err instanceof LLMError && err.status === 400 && /tool|json|pars/i.test(err.message);
      if (!badOutput || attempt >= 3 || deadline - Date.now() < 2000) throw err;
      console.warn(`[agent] ${err.message}; trying the step again`);
    }
  }
}

function parseArgs(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Runs the model with tools until it calls `finish`, or the steps or the time run out (answer null).
 * Function tools run here between steps; built-in ones (Groq's browser_search) run at the provider
 * inside a step.
 */
export async function runAgent<T>(opts: {
  system: string;
  user: string;
  tools: AgentTool[];
  finish: FinishTool<T>;
  builtins?: ToolSpec[];
  /** Tried in order (see completeWithTools); default: the provider's text models. */
  models?: readonly string[];
  reasoningEffort?: ReasoningEffort;
  maxSteps?: number;
  /** Epoch ms after which no new step starts. */
  deadline: number;
  /** A key for this agent only (see completeWithTools); otherwise the server's key. */
  apiKey?: string;
  /** Which agent is calling (models.ts). */
  agent: AgentRole;
}): Promise<AgentRun<T>> {
  const messages: LLMMessage[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user },
  ];
  const specs = [...(opts.builtins ?? []), ...opts.tools.map(asSpec), asSpec(opts.finish)];
  const trace: string[] = [];
  let model: string | null = null;
  let tokens = 0;

  for (let step = 0; step < (opts.maxSteps ?? 5); step++) {
    const left = opts.deadline - Date.now();
    if (left < 2000) {
      trace.push("out of time");
      break;
    }
    // The model that answered last goes first; the others stay behind it for a rate limit.
    const order = model && opts.models ? [model, ...opts.models.filter((m) => m !== model)] : opts.models;
    const turn = await takeStep({ messages, tools: specs, models: order, reasoningEffort: opts.reasoningEffort, apiKey: opts.apiKey, agent: opts.agent }, opts.deadline);
    model = turn.model;
    tokens += turn.tokens;
    trace.push(...turn.executed);

    if (turn.toolCalls.length === 0) {
      // Answered in prose: once, ask for the finish tool instead.
      messages.push({ role: "assistant", content: turn.content }, { role: "user", content: `Send the result with the ${opts.finish.name} tool.` });
      continue;
    }

    messages.push({ role: "assistant", content: turn.content || null, tool_calls: turn.toolCalls });
    for (const call of turn.toolCalls) {
      const name = call.function.name;
      trace.push(name);
      const args = parseArgs(call.function.arguments);
      if (name === opts.finish.name) {
        const answer = args ? opts.finish.parse(args) : null;
        if (answer !== null) return { answer, model, trace, tokens };
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify({ error: "The arguments do not match the schema; fix them and send again." }) });
        continue;
      }
      const tool = opts.tools.find((t) => t.name === name);
      let result: unknown;
      try {
        result = !tool ? { error: `No such tool: ${name}` } : !args ? { error: "The arguments are not JSON." } : await tool.run(args);
      } catch (err) {
        result = { error: err instanceof Error ? err.message : "The tool failed." };
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, MAX_RESULT_CHARS) });
    }
  }
  return { answer: null, model, trace, tokens };
}

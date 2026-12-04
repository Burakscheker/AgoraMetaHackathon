import { complete, errorResponse, extractJson, LLMError, resolveProvider, type LLMMessage } from "@/lib/llm";
import { analystUserPrompt, ANALYST_SYSTEM_PROMPT } from "@/lib/prompts";
import { badRequest, AnalyzeRequest } from "@/lib/requests";
import { analysisJsonSchema, AnalysisSchema, normalizeAnalysis, type Analysis } from "@/lib/schema";

const JSON_SCHEMA_FORMAT = {
  type: "json_schema" as const,
  json_schema: { name: "child_wellbeing_analysis", strict: true, schema: analysisJsonSchema },
};

/**
 * Structured wellbeing analysis of the child's messages.
 * The model answers against a JSON Schema; the reply is validated with Zod,
 * and a reply that does not validate gets one repair attempt.
 */
export async function POST(req: Request) {
  const parsed = AnalyzeRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest();
  const { profile, messages } = parsed.data;
  const childCount = messages.filter((m) => m.role === "child").length;
  if (childCount === 0) return badRequest();

  const conversation: LLMMessage[] = [
    { role: "system", content: ANALYST_SYSTEM_PROMPT },
    { role: "user", content: analystUserPrompt({ ...profile }, messages.map((m) => ({ ...m, id: "", ts: 0 }))) },
  ];

  try {
    let raw = await completeStructured(conversation);
    let result = AnalysisSchema.safeParse(safeExtract(raw));

    if (!result.success) {
      const issues = result.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      raw = await completeStructured([
        ...conversation,
        { role: "assistant", content: raw },
        {
          role: "user",
          content: `Önceki çıktın şemaya uymadı (${issues}). Aynı değerlendirmeyi YALNIZCA şemaya uyan geçerli bir JSON nesnesi olarak yeniden ver.`,
        },
      ]);
      result = AnalysisSchema.safeParse(safeExtract(raw));
    }

    if (!result.success) {
      throw new LLMError("Model geçerli bir analiz üretemedi.", "BAD_OUTPUT");
    }
    const analysis: Analysis = normalizeAnalysis(result.data, childCount);
    return Response.json({ analysis, model: resolveProvider().model });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Ask for schema-constrained JSON; fall back to plain JSON mode if the provider rejects json_schema. */
async function completeStructured(messages: LLMMessage[]): Promise<string> {
  const opts = { messages, temperature: 0.2, maxTokens: 2000, timeoutMs: 60_000 };
  try {
    return await complete({ ...opts, responseFormat: JSON_SCHEMA_FORMAT });
  } catch (err) {
    if (err instanceof LLMError && err.code === "UPSTREAM" && (err.status === 400 || err.status === 422)) {
      console.warn("[analyze] json_schema rejected, retrying with json_object:", err.message);
      return complete({ ...opts, responseFormat: { type: "json_object" } });
    }
    throw err;
  }
}

function safeExtract(raw: string): unknown {
  try {
    return extractJson(raw);
  } catch {
    return null;
  }
}

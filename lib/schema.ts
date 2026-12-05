import { z } from "zod";

/** Emotion keys the model may use. UI labels live in `lib/labels.ts`. */
export const EMOTIONS = [
  "happy",
  "excited",
  "calm",
  "curious",
  "neutral",
  "tired",
  "sad",
  "lonely",
  "anxious",
  "scared",
  "angry",
  "ashamed",
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const CONCERN_LEVELS = ["watch", "attention", "urgent"] as const;
export type ConcernLevel = (typeof CONCERN_LEVELS)[number];

/** Overall level shown to the adult; "none" is derived when there are no concerns. */
export type OverallLevel = "none" | ConcernLevel;

// Range limits are written into descriptions instead of min/max keywords:
// several structured-output backends reject numeric bounds. We clamp after parsing.
export const AnalysisSchema = z.object({
  messages: z
    .array(
      z.object({
        index: z.number().int().describe("Çocuk mesajının [#n] numarası"),
        emotion: z.enum(EMOTIONS),
        valence: z
          .number()
          .describe("-1 (çok olumsuz) ile +1 (çok olumlu) arası duygu değeri"),
        intensity: z.number().describe("0 ile 1 arası duygu yoğunluğu"),
      }),
    )
    .describe("Her çocuk mesajı için bir kayıt, sırayla"),
  overallMood: z.enum(EMOTIONS).describe("Oturumun genel duygu durumu"),
  wellbeingScore: z
    .number()
    .int()
    .describe("0-100 arası genel iyi oluş tahmini (50 = nötr)"),
  themes: z
    .array(
      z.object({
        name: z.string().describe("Kısa Türkçe tema adı, ör. 'Okul', 'Arkadaşlık'"),
        count: z.number().int().describe("Temanın geçtiği çocuk mesajı sayısı"),
      }),
    )
    .describe("Tekrar eden konular, en sık olandan başlayarak, en fazla 6"),
  concerns: z
    .array(
      z.object({
        level: z.enum(CONCERN_LEVELS),
        reason: z
          .string()
          .describe("Olasılık diliyle kısa Türkçe açıklama; en az bir başka olası açıklamayı da an"),
        evidenceQuote: z
          .string()
          .describe("Çocuğun mesajından kelimesi kelimesine alıntı"),
      }),
    )
    .describe("Fark edilen, kesinlik taşımayan sinyaller; yoksa boş dizi"),
  summary: z.string().describe("2-3 cümlelik, gözlem diliyle yazılmış Türkçe oturum özeti; hüküm içermez"),
  openQuestions: z
    .array(z.string())
    .describe("Yetişkinin kendine ya da çocuğa sorabileceği 2-3 açık uçlu, merak eden soru"),
  suggestionsForAdult: z
    .array(z.string())
    .describe("Yetişkine 2-3 sıcak, davet eden Türkçe öneri"),
});

export type Analysis = z.infer<typeof AnalysisSchema>;

function closeObjects(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(closeObjects);
  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$schema") continue;
      out[k] = closeObjects(v);
    }
    if (out.type === "object") out.additionalProperties = false;
    return out;
  }
  return node;
}

/** JSON Schema sent to OpenRouter as `response_format.json_schema.schema`. */
export const analysisJsonSchema = closeObjects(
  z.toJSONSchema(AnalysisSchema),
) as Record<string, unknown>;

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : 0));

/** Clamp numbers, trim lists and keep only messages that exist. */
export function normalizeAnalysis(a: Analysis, childMessageCount: number): Analysis {
  const seen = new Set<number>();
  const messages = a.messages
    .filter((m) => m.index >= 0 && m.index < childMessageCount && !seen.has(m.index) && seen.add(m.index))
    .sort((x, y) => x.index - y.index)
    .map((m) => ({
      ...m,
      valence: clamp(m.valence, -1, 1),
      intensity: clamp(m.intensity, 0, 1),
    }));
  return {
    ...a,
    messages,
    wellbeingScore: Math.round(clamp(a.wellbeingScore, 0, 100)),
    themes: a.themes.filter((t) => t.name.trim()).slice(0, 6),
    concerns: a.concerns.filter((c) => c.reason.trim()).slice(0, 5),
    openQuestions: a.openQuestions.filter((q) => q.trim()).slice(0, 4),
    suggestionsForAdult: a.suggestionsForAdult.filter((s) => s.trim()).slice(0, 4),
  };
}

const LEVEL_RANK: Record<OverallLevel, number> = { none: 0, watch: 1, attention: 2, urgent: 3 };

export function overallLevel(a: Analysis | null): OverallLevel {
  if (!a) return "none";
  return a.concerns.reduce<OverallLevel>(
    (max, c) => (LEVEL_RANK[c.level] > LEVEL_RANK[max] ? c.level : max),
    "none",
  );
}

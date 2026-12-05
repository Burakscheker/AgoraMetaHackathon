import { z } from "zod";

// Structured outputs of Rabit's two model calls. Range limits live in descriptions:
// several structured-output backends reject numeric bounds, so lengths are checked after parsing.

export const QuestionPlanSchema = z.object({
  questions: z
    .array(
      z.object({
        text: z.string().describe("Rabit'in çocuğa sesli soracağı tek soru, Türkçe"),
        kind: z.enum(["explore", "followup"]).describe("explore: yeni alan; followup: önceki bir konuya dönüş"),
        domain: z
          .enum(["okul", "arkadaşlık", "aile_ev", "oyun_hobi", "duygular", "hayal", "beden_uyku", "gurur_başarı"])
          .describe("Sorunun yoklandığı yaşam alanı"),
        reason: z
          .string()
          .describe("Öğretmene: bu soru neden şimdi soruluyor; olasılık diliyle, 1 cümle. Çocuğa gösterilmez"),
        basedOn: z
          .array(z.string())
          .describe("Takip sorusunun dayandığı onaylı cevap ya da gözlem id'leri; keşif sorusunda boş dizi"),
      }),
    )
    .describe("Sıralı soru planı: ısınma, ana sorular, olumlu kapanış"),
});
export type QuestionPlan = z.infer<typeof QuestionPlanSchema>;

export const AckSchema = z.object({
  reply: z.string().describe("Rabit'in çocuğa söyleyeceği 1-2 kısa cümle; soru içermez"),
  needsAdult: z
    .boolean()
    .describe("Cevapta zarar, istismar, tehlike ya da kendine zarar sinyali varsa true; öğretmen hemen uyarılır"),
});
export type Ack = z.infer<typeof AckSchema>;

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

/** JSON Schemas for `response_format: json_schema` (strict needs additionalProperties: false). */
export const questionPlanJsonSchema = closeObjects(z.toJSONSchema(QuestionPlanSchema)) as Record<string, unknown>;
export const ackJsonSchema = closeObjects(z.toJSONSchema(AckSchema)) as Record<string, unknown>;

/**
 * Rules the planner prompt states but models still break now and then. Returns one line per problem;
 * an empty list means the plan is fine. Feed the lines back to the model for one repair attempt.
 */
export function checkQuestionPlan(plan: QuestionPlan, opts: { count: number; maxWords: number; asked: string[] }): string[] {
  const issues: string[] = [];
  if (plan.questions.length !== opts.count) issues.push(`Tam olarak ${opts.count} soru olmalı, ${plan.questions.length} var.`);
  const seen = new Set(opts.asked.map(normalize));
  plan.questions.forEach((q, i) => {
    const n = i + 1;
    const text = q.text.trim();
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words > opts.maxWords) issues.push(`${n}. soru ${words} kelime; en fazla ${opts.maxWords} olmalı.`);
    if ((text.match(/\?/g) ?? []).length !== 1 || !text.endsWith("?")) issues.push(`${n}. soru tek bir soru işaretiyle bitmeli.`);
    if (word("neden|niye|niçin").test(text)) issues.push(`${n}. soruda "neden/niye" var.`);
    if (joinsTwoQuestions(text)) issues.push(`${n}. soru iki soruyu birleştiriyor; tek soruya indir.`);
    if (isYesNo(text)) issues.push(`${n}. soru evet/hayır ile cevaplanabilir; açık uçlu yaz.`);
    if (/\p{Extended_Pictographic}/u.test(text)) issues.push(`${n}. soruda emoji var; sesli okunacak.`);
    if (seen.has(normalize(text))) issues.push(`${n}. soru daha önce sorulmuş.`);
    seen.add(normalize(text));
  });
  return issues;
}

/** Whole-word match that also works next to Turkish letters (`\b` only knows ASCII). */
const word = (alternatives: string) => new RegExp(`(?<!\\p{L})(${alternatives})(?!\\p{L})`, "iu");
const OR_WORDS = word("yoksa|ya da|veya");
const QUESTION_WORDS = word("ne|neler|neyi|nasıl|kim|kimle|kimlerle|hangi|hangisi|nerede|nereye|neden");

/** "… hangisi ve neden …?", "…, kimlerle?", "… yoksa …?": a second question riding on the first. */
function joinsTwoQuestions(text: string): boolean {
  if (OR_WORDS.test(text)) return true;
  if (/,\s*\p{L}+\s*\?$/u.test(text)) return true;
  const afterVe = text.split(/\sve\s/iu).slice(1).join(" ");
  return afterVe !== "" && QUESTION_WORDS.test(afterVe);
}

/** "… oldu mu?" with no question word is yes/no; "Bana … anlatır mısın?" is an invitation and passes. */
function isYesNo(text: string): boolean {
  if (QUESTION_WORDS.test(text) || word("anlatır|anlatsana|anlat").test(text)) return false;
  return word("mı|mi|mu|mü|mısın|misin|musun|müsün|mıydı|miydi|muydu|müydü").test(text);
}

const normalize = (t: string) => t.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

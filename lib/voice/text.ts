/** Text helpers shared by the voice routes and the browser's fallback voice. */

export const MAX_SPOKEN_CHARS = 600;

// Built at runtime: the TS target (ES2017) predates Unicode property escapes.
const EMOJI = new RegExp("[\\p{Extended_Pictographic}\\uFE0F\\u200D]", "gu");
const LETTER = new RegExp("\\p{L}", "u");

/** Emoji and markdown are read out badly (or by name), so strip them before speaking. */
export function speakable(text: string): string {
  return text
    .replace(EMOJI, "")
    .replace(/[*_~`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SPOKEN_CHARS);
}

// Whisper learned these from subtitled videos and "hears" them in silence or noise.
// Written with [iİ] because regex case folding does not map Turkish İ to i.
const WHISPER_HALLUCINATIONS = [
  /altyazı\s*m\.?\s*k\.?/giu,
  /[iİ]zlediğiniz için teşekkür[^.!?]*[.!?]?/giu,
  /(beğenmeyi ve )?abone olmayı unutmay[ıi]n[^.!?]*[.!?]?/giu,
  /bir sonraki videoda görüşmek üzere[^.!?]*[.!?]?/giu,
];

/** Removes the phrases Whisper invents on quiet clips; returns "" when no real words are left. */
export function cleanTranscript(text: string): string {
  let cleaned = text;
  for (const pattern of WHISPER_HALLUCINATIONS) cleaned = cleaned.replace(pattern, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return LETTER.test(cleaned) ? cleaned : "";
}

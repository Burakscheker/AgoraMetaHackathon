/**
 * Removes direct identifiers from free text before it goes to a model: e-mail addresses, Turkish
 * ID numbers (checksum verified), phone numbers, IBANs and, when given, the person's own names.
 * Health content stays: that is what the model is asked to read.
 */

/** T.C. kimlik numarası: 11 digits, not starting with 0, with two check digits. */
export function isValidTcKimlik(s: string): boolean {
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const d = [...s].map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  if ((((odd * 7 - even) % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}

/** ISO 13616 check: move the first four characters to the end, letters to numbers, mod 97 must be 1. */
export function isValidIban(s: string): boolean {
  const iban = s.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  let rem = 0;
  for (const ch of iban.slice(4) + iban.slice(0, 4)) {
    const v = ch >= "A" && ch <= "Z" ? ch.charCodeAt(0) - 55 : Number(ch);
    rem = (rem * (v >= 10 ? 100 : 10) + v) % 97;
  }
  return rem === 1;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Turkish IBAN: TR + 24 digits, often written in groups of four. */
const IBAN_TR = /\bTR\d{2}(?: ?\d){22}(?!\d)/gi;
/** Other IBANs, written without spaces. */
const IBAN_OTHER = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
const TC_KIMLIK = /(?<!\d)[1-9]\d{10}(?!\d)/g;
/** Turkish mobile and landline numbers, with or without +90 / 0 and separators. */
const PHONE = /(?<![\d+])(?:\+?90[\s.-]?)?\(?0?[2-5]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d)/g;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Matches a name as a whole word, ignoring case the Turkish way (I/ı, İ/i). */
function namePattern(name: string): RegExp | null {
  const n = name.trim();
  if (n.length < 2) return null;
  const parts = [...n].map((c) => {
    if (/\s/.test(c)) return "\\s+";
    const lower = c.toLocaleLowerCase("tr");
    const upper = c.toLocaleUpperCase("tr");
    return lower === upper ? escapeRegex(c) : `[${escapeRegex(lower)}${escapeRegex(upper)}]`;
  });
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("")}(?![\\p{L}\\p{N}])`, "gu");
}

export function redact(text: string, opts: { names?: string[] } = {}): string {
  let out = text.replace(EMAIL, "[e-posta]");
  out = out.replace(IBAN_TR, (m) => (isValidIban(m) ? "[IBAN]" : m));
  out = out.replace(IBAN_OTHER, (m) => (isValidIban(m) ? "[IBAN]" : m));
  out = out.replace(TC_KIMLIK, (m) => (isValidTcKimlik(m) ? "[TC kimlik]" : m));
  out = out.replace(PHONE, "[telefon]");
  for (const name of opts.names ?? []) {
    const pattern = namePattern(name);
    if (pattern) out = out.replace(pattern, "[isim]");
  }
  return out;
}

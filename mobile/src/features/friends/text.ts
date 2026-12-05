import { n0 } from '@/lib/format';

/** Turkish wording for the Friends screens: suffixes after names and numbers, name lists, share texts. */

const VOWELS = 'aıoueiöü';

/** Lowercase, with â, î, û read as a, i, u (they harmonize the same way). */
const plain = (word: string) => word.toLocaleLowerCase('tr').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');

const endsInVowel = (word: string) => {
  const last = plain(word).slice(-1);
  return last !== '' && VOWELS.includes(last);
};

/** The vowel of a four-way suffix (ı, i, u, ü) after `word`. */
function harmony(word: string): string {
  const w = plain(word);
  for (let i = w.length - 1; i >= 0; i--) {
    const v = w[i];
    if (VOWELS.includes(v)) return 'aı'.includes(v) ? 'ı' : 'ei'.includes(v) ? 'i' : 'ou'.includes(v) ? 'u' : 'ü';
  }
  return 'i';
}

/** "Ece" → "Ece'nin", "Mert" → "Mert'in", "Arda" → "Arda'nın". */
export function genitive(name: string): string {
  return `${name}'${endsInVowel(name) ? 'n' : ''}${harmony(name)}n`;
}

const ONES = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];

/** The word a number ends with when read aloud: 24 → "dört", 30 → "otuz", 1000 → "bin". */
function lastWord(n: number): string {
  const x = Math.abs(Math.round(n));
  if (x % 10 || x === 0) return ONES[x % 10];
  if (x % 100) return TENS[(x % 100) / 10];
  if (x % 1000) return 'yüz';
  if (x % 1e6) return 'bin';
  return x % 1e9 ? 'milyon' : 'milyar';
}

/** 24 → "24'ü", 642 → "642'si", 1000 → "1.000'i", as in "30 kayıttan 24'ü". */
export function countOf(n: number): string {
  const word = lastWord(n);
  return `${n0(n)}'${endsInVowel(word) ? 's' : ''}${harmony(word)}`;
}

/** ["Ece", "Arda", "Emre"] → "Ece, Arda ve Emre". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}`;
}

/** The ranking banner: "Ece, Arda ve Emre dünden yükseldi"; past three names, "ve 2 kişi daha". */
export function risersLine(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} kişi daha`] : names;
  return `${listNames(shown)} dünden yükseldi`;
}

/** "Dünden 4 puan yukarıda", "Geçen haftadan 2 puan aşağıda", "Dünle aynı". */
export function changeText(delta: number, since: 'day' | 'week'): string {
  const d = Math.round(delta);
  if (d === 0) return since === 'day' ? 'Dünle aynı' : 'Geçen haftayla aynı';
  return `${since === 'day' ? 'Dünden' : 'Geçen haftadan'} ${Math.abs(d)} puan ${d > 0 ? 'yukarıda' : 'aşağıda'}`;
}

/** The same change for screen readers: "dünden 4 yukarı". */
export function changeWords(delta: number): string {
  const d = Math.round(delta);
  return d === 0 ? 'dünle aynı' : `dünden ${Math.abs(d)} ${d > 0 ? 'yukarı' : 'aşağı'}`;
}

/** Share text of "Tebrik et" on the ranking: everyone who went up since yesterday. */
export function cheerRisers(names: readonly string[]): string {
  return names.length === 1
    ? `Tebrikler ${names[0]}! Agora'daki sağlık skorun dünden yükseldi.`
    : `Tebrikler ${listNames(names)}! Agora'daki sağlık skorlarınız dünden yükseldi.`;
}

/** Share text of "Tebrik et" on a friend's page, from what is public: the change, the streak or the score. */
export function cheerPerson(name: string, p: { score: number | null; delta: number | null; streak: number }): string {
  const up = p.delta === null ? 0 : Math.round(p.delta);
  if (up > 0) return `Tebrikler ${name}! Agora'daki sağlık skorun dünden ${up} puan yükseldi.`;
  if (p.streak >= 2) return `Tebrikler ${name}! Agora'da ${p.streak} gündür kayıt serini sürdürüyorsun.`;
  if (p.score !== null) return `Tebrikler ${name}! Agora'daki sağlık skorun ${p.score} / 1000.`;
  return `Tebrikler ${name}! Agora'da böyle devam.`;
}

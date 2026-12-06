/** Wording for the Friends screens: possessives, plurals, name lists, share texts. */

/** "1 point", "4 points". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${Math.abs(n) === 1 ? one : many}`;

/** "Ece" → "Ece's", "James" → "James'". */
export function genitive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** ["Ece", "Arda", "Emre"] → "Ece, Arda and Emre". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The ranking banner: "Ece, Arda and Emre went up since yesterday"; past three names, "2 more". */
export function risersLine(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return `${listNames(shown)} went up since yesterday`;
}

/** "Up 4 points since yesterday", "Down 2 points since last week", "Same as yesterday". */
export function changeText(delta: number, since: 'day' | 'week'): string {
  const d = Math.round(delta);
  const when = since === 'day' ? 'yesterday' : 'last week';
  if (d === 0) return `Same as ${when}`;
  return `${d > 0 ? 'Up' : 'Down'} ${plural(Math.abs(d), 'point')} since ${when}`;
}

/** The same change for screen readers: "up 4 since yesterday". */
export function changeWords(delta: number): string {
  const d = Math.round(delta);
  return d === 0 ? 'same as yesterday' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} since yesterday`;
}

/** Share text of "Cheer" on the ranking: everyone who went up since yesterday. */
export function cheerRisers(names: readonly string[]): string {
  return names.length === 1
    ? `Congrats ${names[0]}! Your health score on Agora went up since yesterday.`
    : `Congrats ${listNames(names)}! Your health scores on Agora went up since yesterday.`;
}

/** Share text of "Cheer" on a friend's page, from what is public: the change, the streak or the score. */
export function cheerPerson(name: string, p: { score: number | null; delta: number | null; streak: number }): string {
  const up = p.delta === null ? 0 : Math.round(p.delta);
  if (up > 0) return `Congrats ${name}! Your health score on Agora went up ${plural(up, 'point')} since yesterday.`;
  if (p.streak >= 2) return `Congrats ${name}! You've kept your Agora streak going for ${p.streak} days.`;
  if (p.score !== null) return `Congrats ${name}! Your health score on Agora is ${p.score} / 1000.`;
  return `Congrats ${name}! Keep it up on Agora.`;
}

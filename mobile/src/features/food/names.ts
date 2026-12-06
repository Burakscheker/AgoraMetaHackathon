/**
 * Meal names for display. Server items carry the portion in the name ("Lentil soup, 1 bowl (250 g)"),
 * and so do the demo seed and the offline sample ("Bread, 2 slices", "Ayran, 250 ml"). Meals saved
 * before the switch to English keep their Turkish names ("Mercimek çorbası, 0,5 kase"); they parse the same.
 */

/** "Lentil soup, 1 bowl (250 g)" → "Lentil soup". Unlike portions.foodName, also for items without portion fields (seed, sample). */
export function dishName(name: string): string {
  return name.replace(/,\s*\d+(?:[.,]\d+)?\s*[^,]*$/, '').trim() || name;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The foods of a meal as one phrase: "Menemen, bread, tea" (comma) or "Simit and tea" (and).
 * Every name after the first starts lowercase, as in the design.
 */
export function foodList(items: readonly { name: string }[], join: 'comma' | 'and' = 'comma'): string {
  const names = items.map((item, i) => (i === 0 ? dishName(item.name) : lowerFirst(dishName(item.name))));
  if (join === 'comma' || names.length < 2) return names.join(', ');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Cuts a label to about `max` characters at a word boundary: "Grilled meatballs, rice…". */
export function clip(s: string, max = 24): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max - 1);
  if (!/[\s,]/.test(s.charAt(max - 1))) {
    const space = cut.lastIndexOf(' ');
    if (space > max / 2) cut = cut.slice(0, space);
  }
  return cut.replace(/(\s+(?:and|ve))?[\s,]*$/, '') + '…';
}

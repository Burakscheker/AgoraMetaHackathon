/**
 * In-memory sliding window per key. Enough for one server process; with several instances each
 * keeps its own count, so move this to a shared store before scaling out.
 */
const hits = new Map<string, number[]>();

/** Records one request for `key` and says whether it is within `limit` per `windowMs`. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  const ok = recent.length < limit;
  if (ok) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [k, times] of hits) if (!times.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return ok;
}

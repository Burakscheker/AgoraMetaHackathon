import "server-only";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "../firebase-admin.ts";
import type { ResolvedFood } from "./meal.ts";
import { FoodRecordSchema, fromRecord, toRecord } from "./research.ts";

/**
 * The shared cache of checked findings: foodCache/{foodKey} in Firestore, written only from here (the
 * rules refuse every client). A food the calorie agent found for one person is there for everyone,
 * and survives a restart, which this server's own memory (agent.ts) does not.
 *
 * A document holds the food's values, the source's name and when it was checked: nothing about who
 * asked. Only findings that passed the checks are written, and a document is read back through the
 * same checks. Misses are not stored here.
 *
 * It needs the service account (FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) or the emulator. Without
 * them, and whenever Firestore is slow or fails, the cache is simply skipped.
 */

const COLLECTION = "foodCache";
/** A finding older than this is researched again. */
const FRESH_MS = 30 * 24 * 3600_000;
/** A lookup waits this long for the cache; past it the agent is asked instead. */
const READ_TIMEOUT_MS = 1500;

function db() {
  const configured = (process.env.FIREBASE_CLIENT_EMAIL?.trim() && process.env.FIREBASE_PRIVATE_KEY?.trim()) || process.env.FIRESTORE_EMULATOR_HOST?.trim();
  if (!configured || !process.env.FIREBASE_PROJECT_ID?.trim()) return null;
  try {
    return getFirestore(adminApp());
  } catch {
    return null;
  }
}

/** Document ids are foodKeys: lowercase letters, digits and "_". Anything else is not looked up. */
const validKey = (key: string) => /^[a-z0-9_]{1,80}$/.test(key);

/** Fresh findings for these foodKeys. Never throws. */
export async function sharedFindings(keys: readonly string[]): Promise<Map<string, ResolvedFood>> {
  const out = new Map<string, ResolvedFood>();
  const store = db();
  const wanted = keys.filter(validKey).slice(0, 12);
  if (!store || wanted.length === 0) return out;
  try {
    const read = store.getAll(...wanted.map((key) => store.collection(COLLECTION).doc(key)));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS));
    const docs = await Promise.race([read, timeout]);
    if (!docs) return out;
    for (const doc of docs) {
      const data = doc.data();
      if (!data || typeof data.checkedAt !== "number" || Date.now() - data.checkedAt > FRESH_MS) continue;
      const record = FoodRecordSchema.safeParse(data.food);
      const found = record.success ? fromRecord(record.data) : null;
      if (found) out.set(doc.id, found);
    }
  } catch (err) {
    console.warn("[food-cache] read failed:", err instanceof Error ? err.message : err);
  }
  return out;
}

/** Stores a checked finding. Not awaited by a request: a failed write only means the food is researched again. */
export function shareFinding(key: string, found: ResolvedFood): void {
  const store = db();
  if (!store || !validKey(key)) return;
  store
    .collection(COLLECTION)
    .doc(key)
    .set({ food: toRecord(found), checkedAt: Date.now() })
    .catch((err: unknown) => console.warn("[food-cache] write failed:", err instanceof Error ? err.message : err));
}

/**
 * The one place model ids live. Agents ask for a role, never an id: changing a model is one line here.
 * Ids checked against GET https://openrouter.ai/api/v1/models on 2026-12-06; all of them take images
 * (architecture.input_modalities) and json_schema, and all of them always reason (it cannot be turned off).
 *
 * `primary` is tried first; `fallback` when the primary keeps failing (timeout, 429, 5xx, gone).
 */
export const MODELS = {
  /** Chat: what a message is, and where it goes. */
  router: { primary: "meta/muse-ember", fallback: "meta/muse-glimmer-30b" },
  /** Typed meal → foods and portions. */
  meal: { primary: "meta/muse-ember", fallback: "meta/muse-glimmer-30b" },
  /** Daily note → water, cigarettes, sleep; also workouts. */
  dayNote: { primary: "meta/muse-ember", fallback: "meta/muse-glimmer-30b" },
  /** Only when the table and Open Food Facts leave a food unclear (lib/foods/agent.ts). */
  calorieResearch: { primary: "meta/muse-ember", fallback: "meta/muse-glimmer-30b" },
  /** Meal photo → foods. Ember takes images, so it goes first; Spark if Ember's answers are poor. */
  vision: { primary: "meta/muse-ember", fallback: "meta/muse-spark-1.3" },
  /** Write gate, second tier: only lines the rules flagged (lib/foods/control.ts). */
  control: { primary: "meta/muse-spark-1.3", fallback: "meta/muse-ember" },
  /** Blood-test PDF → five values (and the short summary). */
  reader: { primary: "meta/muse-spark-1.3", fallback: "meta/muse-glimmer-30b" },
  /** Checks the reader: must be a different model from the reader's. */
  verifier: { primary: "meta/muse-wonder", fallback: "meta/muse-glimmer-30b" },
  /** Writes the text of a notification; the score engine decides whether to send one. */
  alert: { primary: "meta/muse-ember", fallback: "meta/muse-glimmer-30b" },
} as const satisfies Record<string, { primary: string; fallback: string }>;

export type AgentRole = keyof typeof MODELS;

/** Primary then fallback, without repeats. LLM_MODEL_<ROLE> (e.g. LLM_MODEL_VISION) overrides the primary. */
export function modelsFor(role: AgentRole, env: Record<string, string | undefined> = process.env): string[] {
  const override = env[`LLM_MODEL_${role.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`]?.trim();
  const { primary, fallback } = MODELS[role];
  return [...new Set([override || primary, fallback])];
}

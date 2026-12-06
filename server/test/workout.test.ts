import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeWorkout } from "../lib/workout/parse.ts";

const m = (over: Partial<Parameters<typeof normalizeWorkout>[0]>) => ({ type: "running" as const, minutes: 30, distanceKm: 5, intensity: "moderate" as const, name: "Easy run", ...over });

test("a run with time and distance is kept", () => {
  assert.deepEqual(normalizeWorkout(m({})), { type: "kosu", minutes: 30, distanceKm: 5, intensity: "moderate", name: "Easy run" });
});

test("not a workout → null", () => {
  assert.equal(normalizeWorkout(m({ type: "none" })), null);
});

test("an impossible pace drops the distance, not the workout", () => {
  // 50 km in 30 minutes is not a run.
  assert.equal(normalizeWorkout(m({ distanceKm: 50 }))?.distanceKm, null);
  // Gym sessions have no distance.
  assert.equal(normalizeWorkout(m({ type: "fitness", distanceKm: 3 }))?.distanceKm, null);
});

test("minutes out of range are left for the app to ask", () => {
  assert.equal(normalizeWorkout(m({ minutes: 0 }))?.minutes, null);
  assert.equal(normalizeWorkout(m({ minutes: 2000 }))?.minutes, null);
  assert.equal(normalizeWorkout(m({ minutes: 44.6 }))?.minutes, 45);
});

test("an empty or odd name gets a plain one", () => {
  assert.equal(normalizeWorkout(m({ name: "  " }))?.name, "Run");
  assert.equal(normalizeWorkout(m({ type: "swimming", minutes: 40, distanceKm: 1.5, name: "<b>" }))?.name, "b");
});

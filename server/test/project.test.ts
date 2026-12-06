import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EXAMPLE_CONFIG as cfg } from "../lib/scoring/config.ts";
import { dayScore } from "../lib/scoring/day.ts";
import { applyLever, project } from "../lib/scoring/project.ts";
import { defaultTargets } from "../lib/scoring/targets.ts";
import type { BodyInput, DayInput } from "../lib/scoring/types.ts";

const person: BodyInput = { heightCm: 168, weightKg: 63, age: 26, sex: "female" };
const targets = defaultTargets(person, cfg);
const ctx = { targets, tobaccoBaselinePerDay: 8 };

/** Short nights, few steps, some smoking: room to improve. */
const days: DayInput[] = [
  { sleep: { hours: 5.5, bedtimeDeviationH: 1.5 }, activity: { steps: 3000 }, waterMl: 800, tobacco: { cigarettes: 8, hookahSessions: 0 } },
  { sleep: { hours: 6.5, bedtimeDeviationH: 0.5 }, activity: { steps: 6000 }, waterMl: 1500, tobacco: { cigarettes: 6, hookahSessions: 0 } },
  { sleep: { hours: 7, bedtimeDeviationH: 1 }, activity: { steps: 4000 }, waterMl: 1200, tobacco: { cigarettes: 9, hookahSessions: 0 } },
  { sleep: { hours: 5, bedtimeDeviationH: 2 }, activity: { steps: 2500 }, tobacco: { cigarettes: 10, hookahSessions: 0 }, alcohol: { drinksLast7Days: 6 } },
];

const run = (lever: Parameters<typeof applyLever>[1], horizon = 90) => project({ currentScore: 650, days, ctx, lever, horizon, paths: 200 }, cfg);

describe("score projection", () => {
  test("a change only ever improves a day", () => {
    for (const lever of ["sleep", "steps", "water", "smoke_less", "no_alcohol"] as const) {
      for (const d of days) {
        const before = dayScore(d, { ...ctx, currentScore: 650 }, cfg).total;
        const after = dayScore(applyLever(d, lever, targets), { ...ctx, currentScore: 650 }, cfg).total;
        assert.ok(after >= before - 1e-9, `${lever} lowered a day`);
      }
    }
  });

  test("a day that already meets the change stays the same", () => {
    const good: DayInput = { sleep: { hours: 8, bedtimeDeviationH: 0 }, waterMl: 3000 };
    assert.deepEqual(applyLever(good, "water", targets), good);
    assert.deepEqual(applyLever(good, "sleep", targets).sleep, { hours: 8, bedtimeDeviationH: 0 });
    assert.deepEqual(applyLever({}, "smoke_less", targets), {}, "no tobacco logged stays neutral");
  });

  test("starts at today's score, bands ordered, the changed future above", () => {
    const p = run("sleep");
    assert.equal(p.days[0], 0);
    assert.equal(p.days.at(-1), 90);
    assert.deepEqual(p.now[0], [650, 650, 650, 650, 650]);
    for (const q of [...p.now, ...p.changed]) for (let i = 1; i < 5; i++) assert.ok(q[i] >= q[i - 1]);
    assert.ok(p.changed.at(-1)![2] > p.now.at(-1)![2], "better sleep ends higher");
    assert.ok(p.dayMean.changed > p.dayMean.now);
  });

  test("moves towards the person's typical day and stays in range", () => {
    const p = run("water", 365);
    const end = p.now.at(-1)!;
    assert.ok(Math.abs(end[2] - p.dayMean.now) < 40, `median ${end[2]} vs mean day ${p.dayMean.now}`);
    for (const q of [...p.now, ...p.changed]) assert.ok(q[0] >= 0 && q[4] <= cfg.initial.max);
  });

  test("the same request gives the same picture", () => {
    assert.deepEqual(run("steps"), run("steps"));
  });
});

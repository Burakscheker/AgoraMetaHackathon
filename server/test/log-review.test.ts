import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { normalizeLog, type LogModelOutput } from "../lib/log/normalize.ts";
import { logTrace, reviewLog } from "../lib/log/review.ts";

describe("daily note review", () => {
  const empty: LogModelOutput = { bedtime: null, wakeTime: null, sleepHours: null, steps: null, exerciseMinutes: null, waterMl: null, cigarettes: null, hookahSessions: null, alcoholDrinks: null };
  const review = (raw: Partial<LogModelOutput>) => {
    const full = { ...empty, ...raw };
    const parse = normalizeLog(full, { tracksTobacco: false });
    return { parse, checks: reviewLog(full, parse) };
  };

  test("values in range are auto, unusual ones are to check, and fields the note skipped are not listed", () => {
    const { checks } = review({ waterMl: 400, cigarettes: 4, steps: 45_000, sleepHours: 2 });
    assert.deepEqual(checks, [
      { field: "sleep", review: "confirm", flags: ["unusual_value"] },
      { field: "steps", review: "confirm", flags: ["unusual_value"] },
      { field: "waterMl", review: "auto", flags: [] },
      { field: "cigarettes", review: "auto", flags: [] },
    ]);
  });

  test("a value normalizeLog refused is 'ask', with normalizeLog's own question", () => {
    const { parse, checks } = review({ waterMl: 90_000, cigarettes: 3 });
    assert.equal(parse.entry.waterMl, undefined);
    const water = checks.find((c) => c.field === "waterMl");
    assert.equal(water?.review, "ask");
    assert.deepEqual(water?.flags, ["out_of_range"]);
    assert.match(water?.question ?? "", /^The water amount I read \(90,000\) is outside the usual range\./);
    assert.ok(parse.questions.includes(water?.question ?? ""));
  });

  test("the trace counts, and says nothing the person wrote", () => {
    const { parse, checks } = review({ waterMl: 90_000, cigarettes: 3, steps: 45_000 });
    const [step] = logTrace(checks, parse.questions);
    assert.equal(step.name, "normalize_daily_log");
    assert.equal(step.detail, `2 kept, 1 to check, 1 out of range, ${parse.questions.length} questions`);
    assert.deepEqual(logTrace([], []), [{ name: "normalize_daily_log", detail: "nothing to log" }]);
  });
});

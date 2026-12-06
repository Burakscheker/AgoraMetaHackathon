import assert from "node:assert/strict";
import { test } from "node:test";
import { alertNumbersOk, decideAlerts } from "../lib/alerts/decide.ts";

test("only items under their limit raise an alert, worst first, at most two", () => {
  const alerts = decideAlerts({ water: 0.2, sleep: 0.9, nutrition: 0.1, tobacco: 0.3, activity: null });
  assert.deepEqual(alerts.map((a) => a.topic), ["nutrition", "water"]);
  assert.deepEqual(decideAlerts({ water: 0.8 }), []);
});

test("a written alert may only use the numbers it was given", () => {
  const [alert] = decideAlerts({ water: 0.2 }, { water: { ml: 500, targetMl: 2500 } });
  assert.ok(alertNumbersOk("You've had 500 ml of 2500 ml today.", alert));
  assert.ok(!alertNumbersOk("Drink 3 more glasses.", alert));
});

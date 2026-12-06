import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAgainstText, checkDate, checkPrevious, combine, focusText, isOptimal, parsePrinted, statusOf, summaryNumbersOk, toAppUnit, type ReaderOutput } from "../lib/labs/markers.ts";

const REPORT = `ÖRNEK LABORATUVARI
Numune tarihi: 28.11.2026
Test Sonuç Birim Referans
Açlık Kan Şekeri (Glukoz) 94 mg/dL 70 - 100
HbA1c 5,4 % 4,0 - 5,6
LDL Kolesterol 142 mg/dL < 130
HDL Kolesterol
48 mg/dL > 40
Trigliserit 160 mg/dL < 150
Önceki sonuç: LDL Kolesterol 151 mg/dL (12.05.2026)`;

const v = (id: ReaderOutput["values"][number]["id"], printed: string, unit: string) => ({ id, printed, unit, line: "", previous: "" });

test("parsePrinted reads comma and dot decimals", () => {
  assert.equal(parsePrinted("5,4"), 5.4);
  assert.equal(parsePrinted("5.4"), 5.4);
  assert.equal(parsePrinted("1.234,5"), 1234.5);
  assert.equal(parsePrinted("94"), 94);
  assert.equal(parsePrinted("94-100"), null);
  assert.equal(parsePrinted("abc"), null);
});

test("toAppUnit converts mmol units", () => {
  assert.equal(Math.round(toAppUnit("glucose_fasting", 5.2, "mmol/L")!), 94);
  assert.equal(Math.round(toAppUnit("ldl", 3.67, "mmol/L")!), 142);
  assert.equal(toAppUnit("hba1c", 5.4, "%"), 5.4);
  assert.equal(Math.round(toAppUnit("hba1c", 36, "mmol/mol")! * 10) / 10, 5.4);
  assert.equal(toAppUnit("ldl", 142, "g/L"), null);
});

test("checkAgainstText keeps a value printed next to its name", () => {
  const r = checkAgainstText(REPORT, v("hba1c", "5,4", "%"));
  assert.deepEqual(r, { ok: true, value: { id: "hba1c", label: "HbA1c", value: 5.4, unit: "%" } });
  // Name and value on separate lines, as tables often come out of a PDF.
  assert.equal(checkAgainstText(REPORT, v("hdl", "48", "mg/dL")).ok, true);
});

test("checkAgainstText rejects numbers that are not in the report or are impossible", () => {
  assert.equal(checkAgainstText(REPORT, v("ldl", "128", "mg/dL")).ok, false);
  // 130 is printed, but as the reference limit on the LDL line: the agents must catch that; here it is still on the line.
  assert.equal(checkAgainstText(REPORT, v("glucose_fasting", "9400", "mg/dL")).ok, false);
  assert.equal(checkAgainstText(REPORT, v("triglycerides", "160", "furlong")).ok, false);
});

test("combine keeps only values both checks pass", () => {
  const reader: ReaderOutput = {
    date: "2026-11-28",
    fasting: "yes",
    values: [v("glucose_fasting", "94", "mg/dL"), v("ldl", "142", "mg/dL"), v("hdl", "41", "mg/dL"), v("triglycerides", "160", "mg/dL")],
  };
  const { values, rejected } = combine(REPORT, reader, {
    checks: [
      { id: "glucose_fasting", verdict: "confirmed", reason: "printed", previous_verdict: "none" },
      { id: "ldl", verdict: "wrong", reason: "reference limit", previous_verdict: "none" },
      { id: "hdl", verdict: "confirmed", reason: "printed", previous_verdict: "none" },
    ],
  });
  assert.deepEqual(
    values.map((x) => [x.id, x.value]),
    [["glucose_fasting", 94]],
  );
  assert.deepEqual(
    rejected.map((x) => x.id),
    ["ldl", "hdl", "triglycerides"],
  );
});

test("checkDate accepts real recent dates only", () => {
  const today = new Date("2026-12-06T12:00:00Z");
  assert.equal(checkDate("2026-11-28", today), "2026-11-28");
  assert.equal(checkDate("2026-02-30", today), null);
  assert.equal(checkDate("2019-01-01", today), null);
  assert.equal(checkDate("", today), null);
});

test("checkPrevious keeps an earlier result printed next to the marker only", () => {
  assert.equal(checkPrevious(REPORT, { ...v("ldl", "142", "mg/dL"), previous: "151" }), 151);
  assert.equal(checkPrevious(REPORT, { ...v("ldl", "142", "mg/dL"), previous: "155" }), undefined);
  assert.equal(checkPrevious(REPORT, { ...v("hdl", "48", "mg/dL"), previous: "151" }), undefined);
  assert.equal(checkPrevious(REPORT, { ...v("ldl", "142", "mg/dL"), previous: "" }), undefined);
});

test("combine adds the earlier result only when validation2 confirms it", () => {
  const reader: ReaderOutput = { date: "", fasting: "yes", values: [{ ...v("ldl", "142", "mg/dL"), previous: "151" }] };
  const confirmed = combine(REPORT, reader, { checks: [{ id: "ldl", verdict: "confirmed", reason: "printed", previous_verdict: "confirmed" }] });
  assert.equal(confirmed.values[0].previous, 151);
  const doubted = combine(REPORT, reader, { checks: [{ id: "ldl", verdict: "confirmed", reason: "printed", previous_verdict: "wrong" }] });
  assert.equal(doubted.values[0].previous, undefined);
});

test("summaryNumbersOk rejects numbers that are not values or range limits", () => {
  const values = [
    { id: "ldl" as const, label: "LDL cholesterol", value: 142, unit: "mg/dL" as const, previous: 151 },
    { id: "hba1c" as const, label: "HbA1c", value: 5.4, unit: "%" as const },
  ];
  assert.equal(summaryNumbersOk("LDL is 142 mg/dL, down 9 from 151; aim for under 100. HbA1c 5,4% is fine.", values), true);
  assert.equal(summaryNumbersOk("LDL at 142 raises your heart risk by 30%.", values), false);
});

test("statusOf and isOptimal follow the shown ranges", () => {
  assert.equal(statusOf("ldl", 142), "borderline");
  assert.equal(isOptimal("ldl", 99), true);
  assert.equal(isOptimal("hdl", 48), false);
  assert.equal(isOptimal("glucose_fasting", 94), false);
});

test("a value copied with its unit is still read", () => {
  // The reader sometimes puts the unit into the number: "104 mg/dL", "5,4 %".
  const r = checkAgainstText(REPORT, v("glucose_fasting", "94 mg/dL", ""));
  assert.deepEqual(r, { ok: true, value: { id: "glucose_fasting", label: "Fasting glucose", value: 94, unit: "mg/dL" } });
  assert.equal(checkAgainstText(REPORT, v("hba1c", "5,4 %", "%")).ok, true);
  assert.equal(checkAgainstText(REPORT, v("ldl", "142 mg/dL", "mg/dL")).ok, true);
  assert.equal(checkAgainstText(REPORT, v("hdl", "48mg/dL", "mg/dL")).ok, true);
  assert.equal(checkPrevious(REPORT, { ...v("ldl", "142 mg/dL", "mg/dL"), previous: "151 mg/dL" }), 151);
  // Still one number: a range or two numbers are not.
  assert.equal(checkAgainstText(REPORT, v("glucose_fasting", "70 - 100 mg/dL", "")).ok, false);
});

test("focusText keeps the five tests in a long report", () => {
  const filler = Array.from({ length: 600 }, (_, i) => `Kreatinin ${i} mg/dL 0,6 - 1,2`).join("\n");
  const long = `${REPORT}\n${filler}\nTrigliserit 177 mg/dL < 150\n${filler}`;
  const cut = focusText(long, 14_000);
  assert.ok(cut.length <= 14_000);
  assert.ok(cut.includes("Numune tarihi: 28.11.2026"));
  assert.ok(cut.includes("Trigliserit 177 mg/dL"));
  assert.equal(focusText(REPORT, 14_000), REPORT);
});

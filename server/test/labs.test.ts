import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAgainstText, checkDate, combine, parsePrinted, toAppUnit, type ReaderOutput } from "../lib/labs/markers.ts";

const REPORT = `ÖRNEK LABORATUVARI
Numune tarihi: 28.11.2026
Test Sonuç Birim Referans
Açlık Kan Şekeri (Glukoz) 94 mg/dL 70 - 100
HbA1c 5,4 % 4,0 - 5,6
LDL Kolesterol 142 mg/dL < 130
HDL Kolesterol
48 mg/dL > 40
Trigliserit 160 mg/dL < 150`;

const v = (id: ReaderOutput["values"][number]["id"], printed: string, unit: string) => ({ id, printed, unit, line: "" });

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
      { id: "glucose_fasting", verdict: "confirmed", reason: "printed" },
      { id: "ldl", verdict: "wrong", reason: "reference limit" },
      { id: "hdl", verdict: "confirmed", reason: "printed" },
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

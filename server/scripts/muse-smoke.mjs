/**
 * Tries every agent with a few sample inputs against a running server (npm run dev, with
 * AUTH_DEV_UID set so `Bearer dev` works), then sums the server's `[llm] agent=...` log lines per agent.
 *
 *   node scripts/muse-smoke.mjs --base http://localhost:3000 --log dev.log [--image meal.jpg]
 *
 * Inputs are made up; no real health data. Prints a markdown table.
 */
import { readFileSync, existsSync } from "node:fs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = arg("base", "http://localhost:3000");
const LOG = arg("log", "dev.log");
const IMAGE = arg("image", "");
const startOffset = existsSync(LOG) ? readFileSync(LOG, "utf8").length : 0;

async function post(path, body) {
  const t = Date.now();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: "Bearer dev", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ms: Date.now() - t, json };
}

/** A one-page text PDF with made-up lab lines (no real patient). */
function labPdf() {
  const lines = [
    "Sample Lab - Biochemistry  Date: 2026-11-28  Fasting: yes",
    "Test                 Result   Unit    Reference",
    "Glucose (fasting)    92       mg/dL   70-100",
    "HbA1c                5.4      %       4.0-5.6",
    "LDL Cholesterol      128      mg/dL   0-130",
    "HDL Cholesterol      52       mg/dL   >40",
    "Triglycerides        141      mg/dL   0-150",
  ];
  const text = lines.map((l, i) => `BT /F1 11 Tf 50 ${760 - i * 18} Td (${l}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1").toString("base64");
}

const cases = [
  ["router", "/api/chat-reply", { text: "hi, how are you?" }],
  ["router", "/api/chat-reply", { text: "had 2 glasses of water and 3 cigarettes today" }],
  ["router", "/api/chat-reply", { text: "lunch was lentil soup and bread" }],
  ["meal", "/api/meal-text", { text: "2 eggs and a slice of toast for breakfast" }],
  ["meal", "/api/meal-text", { text: "a big plate of pasta with meatballs and a coke" }],
  ["meal", "/api/meal-text", { text: "200 g grilled chicken, rice and a salad" }],
  ["dayNote", "/api/log-parse", { text: "drank about 2 liters of water, smoked 4 cigarettes", tracksTobacco: true }],
  ["dayNote", "/api/log-parse", { text: "slept 23:30 to 7:00, 6 glasses of water" }],
  ["dayNote", "/api/workout-parse", { text: "ran 5 km in 30 minutes" }],
  ["calorieResearch", "/api/food-lookup", { foods: [{ name: "Ülker Çikolatalı Gofret", amount: 1, unit: "piece" }] }],
  ["calorieResearch", "/api/food-lookup", { foods: [{ name: "mercimek köftesi", amount: 4, unit: "piece" }] }],
  ["reader+verifier", "/api/lab-read", { pdf: labPdf() }],
  ["alert", "/api/score/day", { currentScore: 600, body: { heightCm: 175, weightKg: 75, age: 30, sex: "male" }, tobaccoBaselinePerDay: 5, day: { waterMl: 400, sleep: { hours: 4.5 } } }],
];
if (IMAGE && existsSync(IMAGE)) {
  const image = readFileSync(IMAGE).toString("base64");
  cases.push(["vision", "/api/meal-estimate", { image, mimeType: "image/jpeg" }]);
  cases.push(["vision", "/api/meal-estimate", { image, mimeType: "image/jpeg" }]);
}

console.log("| case | path | status | ms | summary |\n|---|---|---|---|---|");
for (const [name, path, body] of cases) {
  try {
    const r = await post(path, body);
    const j = r.json;
    const summary = JSON.stringify(j.items ?? j.values ?? j.alerts ?? j.foods ?? j.kind ?? j.error ?? j).slice(0, 140).replace(/\|/g, "/");
    console.log(`| ${name} | ${path} | ${r.status} | ${r.ms} | ${summary} |`);
  } catch (err) {
    console.log(`| ${name} | ${path} | ERR | - | ${err.message} |`);
  }
}

await new Promise((r) => setTimeout(r, 1500));
if (!existsSync(LOG)) process.exit(0);
const lines = readFileSync(LOG, "utf8").slice(startOffset).split("\n");
const re = /\[llm\] agent=(\S+) model=(\S+) ok=(\S+)(?: status=\d+)? tokens=(\d+)\+(\d+) \(reasoning (\d+)\) cost=\$([\d.]+) ms=(\d+)/;
const by = new Map();
for (const l of lines) {
  const m = re.exec(l);
  if (!m) continue;
  const key = `${m[1]} | ${m[2]}`;
  const a = by.get(key) ?? { n: 0, fail: 0, pin: 0, out: 0, rz: 0, cost: 0, ms: 0 };
  a.n++;
  if (m[3] !== "true") a.fail++;
  a.pin += +m[4]; a.out += +m[5]; a.rz += +m[6]; a.cost += +m[7]; a.ms += +m[8];
  by.set(key, a);
}
console.log("\n| agent | model | calls | failed | avg in | avg out (reasoning) | avg cost $ | total cost $ | avg ms |\n|---|---|---|---|---|---|---|---|---|");
for (const [k, a] of by) {
  const ok = Math.max(1, a.n - a.fail);
  console.log(`| ${k} | ${a.n} | ${a.fail} | ${Math.round(a.pin / ok)} | ${Math.round(a.out / ok)} (${Math.round(a.rz / ok)}) | ${(a.cost / ok).toFixed(6)} | ${a.cost.toFixed(6)} | ${Math.round(a.ms / a.n)} |`);
}

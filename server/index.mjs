// HealthOps AI service: the three endpoints the app's services/ai.ts calls (README → "For the AI team").
// Talks to any OpenAI-compatible API; defaults to Groq. The API key stays here, never in the app.
// Run: node index.mjs   (reads server/.env)
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

// --- config ------------------------------------------------------------------------------
const env = { ...loadEnv(new URL('./.env', import.meta.url)), ...process.env };
const API_KEY = env.GROQ_API_KEY ?? env.AI_API_KEY;
const BASE_URL = (env.AI_BASE_URL ?? 'https://api.groq.com/openai/v1').replace(/\/$/, '');
// Muse Glimmer is not reachable for us yet; these are the stand-ins. Swap with env vars.
const VISION_MODEL = env.VISION_MODEL ?? 'qwen/qwen3.8-27b';
const TEXT_MODEL = env.TEXT_MODEL ?? 'openai/gpt-oss-120b';
const PORT = Number(env.PORT ?? 8787);

if (!API_KEY) {
  console.error('Missing GROQ_API_KEY in server/.env');
  process.exit(1);
}

function loadEnv(url) {
  try {
    return Object.fromEntries(
      readFileSync(url, 'utf8')
        .split(/\r?\n/)
        .filter((l) => /^\s*[A-Z0-9_]+\s*=/.test(l))
        .map((l) => {
          const i = l.indexOf('=');
          return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
        }),
    );
  } catch {
    return {};
  }
}

// --- model call -----------------------------------------------------------------------------
async function chat(model, messages, { json = true, schema = null, maxTokens = 800 } = {}) {
  const body = { model, messages, temperature: 0.2, max_completion_tokens: maxTokens };
  if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'out', strict: true, schema } };
  else if (json) body.response_format = { type: 'json_object' };
  if (model.startsWith('qwen/')) body.reasoning_format = 'hidden';
  if (model.startsWith('openai/gpt-oss')) body.reasoning_effort = 'low';
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error?.message ?? `model answered ${res.status}`), { status: res.status });
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!json) return text.trim();
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new Error('model did not return JSON');
  }
}

const num = (v, lo, hi) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};

// --- endpoints ------------------------------------------------------------------------------
const MEAL_PROMPT = `You estimate calories and macros from one photo of food or drink.
Return JSON only: {"items":[{"name":string,"kcal":number,"protein":number,"carbs":number,"fat":number}],"confidence":"low"|"medium"|"high","note":string}
- One item per distinct food or drink you can see. Name it in English with an assumed portion, e.g. "Lentil soup, 1 bowl (300 ml)".
- kcal per item for that portion; protein, carbs, fat in grams. Round to whole numbers.
- confidence: "high" only for a clear single item with a standard portion; "low" when portions or ingredients are guesses.
- note: one short sentence on the main assumption (portion size, hidden oil or sugar).
- If there is no food or drink in the photo, return {"items":[],"confidence":"low","note":"No food or drink found in the photo."}
- Estimates only. No health advice, no judgment of the meal.`;

async function mealEstimate({ image, mimeType }) {
  if (typeof image !== 'string' || image.length < 100) throw Object.assign(new Error('image (base64) is required'), { status: 400 });
  const out = await chat(VISION_MODEL, [
    { role: 'system', content: MEAL_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Estimate this meal or drink.' },
        { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${image}` } },
      ],
    },
  ]);
  const items = (Array.isArray(out.items) ? out.items : [])
    .map((i) => ({
      name: String(i?.name ?? '').slice(0, 80),
      kcal: Math.round(num(i?.kcal, 0, 5000) ?? 0),
      protein: Math.round(num(i?.protein, 0, 500) ?? 0),
      carbs: Math.round(num(i?.carbs, 0, 1000) ?? 0),
      fat: Math.round(num(i?.fat, 0, 500) ?? 0),
    }))
    .filter((i) => i.name);
  return {
    items,
    totalKcal: items.reduce((s, i) => s + i.kcal, 0),
    confidence: ['low', 'medium', 'high'].includes(out.confidence) ? out.confidence : 'low',
    model: VISION_MODEL,
    note: typeof out.note === 'string' ? out.note.slice(0, 200) : undefined,
  };
}

const PARSE_PROMPT = `You are the intake agent of HealthOps, a habit simulator for sleep.
The person asks a "what if" question. Turn it into changes to these levers. Return JSON only:
{"c":number|null,"s":number|null,"r":number|null,"h":14|365|3650|null,"refused":string|null}
- c: time of the last caffeine (coffee, tea, cola, energy drink), as a clock hour: 14:30 = 14.5. Range 12–21.
- s: time screens go off, clock hour; after midnight add 24 (00:30 = 24.5). Range 21–26.
- r: bedtime spread in hours (± how much bedtime varies). "same bedtime every night" = 0.25. Range 0.2–1.4.
- h: horizon in days: about two weeks = 14, a year = 365, ten years or "for years" = 3650.
- null for every lever the question does not mention. Never copy the current values back. "Stop coffee" without a time means c = 14.
- If the question is about drugs, medication, supplements, doses or a diagnosis, set every lever to null and
  "refused" to one polite sentence: HealthOps covers habits only, ask a doctor or pharmacist. Otherwise "refused": null.`;

const PARSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['c', 's', 'r', 'h', 'refused'],
  properties: {
    c: { type: ['number', 'null'] },
    s: { type: ['number', 'null'] },
    r: { type: ['number', 'null'] },
    h: { type: ['integer', 'null'], enum: [14, 365, 3650, null] },
    refused: { type: ['string', 'null'] },
  },
};

/** A value the question set, clamped to the slider range; anything implausible means "unchanged". */
const lever = (v, lo, hi, okLo, okHi) => {
  const n = Number(v);
  return v === null || v === undefined || !Number.isFinite(n) || n < okLo || n > okHi ? null : Math.min(hi, Math.max(lo, n));
};

async function whatifParse({ question, current }) {
  if (typeof question !== 'string' || !question.trim()) throw Object.assign(new Error('question is required'), { status: 400 });
  const cur = current ?? {};
  const out = await chat(TEXT_MODEL, [
    { role: 'system', content: PARSE_PROMPT },
    { role: 'user', content: `Current levers: ${JSON.stringify(cur)}\nQuestion: ${question.slice(0, 300)}` },
  ]);
  if (typeof out.refused === 'string' && out.refused.trim()) return { lever: cur, refused: out.refused.slice(0, 300) };
  const h = [14, 365, 3650].includes(Number(out.h)) ? Number(out.h) : cur.h;
  return {
    lever: {
      c: lever(out.c, 12, 21, 6, 24) ?? cur.c,
      s: lever(out.s, 21, 26, 18, 30) ?? cur.s,
      r: lever(out.r, 0.2, 1.4, 0.1, 3) ?? cur.r,
      h,
    },
  };
}

const EXPLAIN_PROMPT = `You explain one HealthOps simulation result to the person, in English.
One or two short sentences, second person. Lead with the extra sleep per night, then at most one more figure.
Use the given ranges, never a single promised number; say "likely" or "about". No medical advice,
no drugs, no diagnosis. Do not invent numbers that are not in the result. Plain text, no markdown.`;

async function explain({ question, summary }) {
  const text = await chat(
    TEXT_MODEL,
    [
      { role: 'system', content: EXPLAIN_PROMPT },
      { role: 'user', content: `Question: ${String(question ?? '').slice(0, 300)}\nResult: ${describe(summary)}` },
    ],
    { json: false, maxTokens: 300 },
  );
  return { text: text.slice(0, 500) };
}

/** The summary in words, so the model cannot mix up which range is which. */
function describe(s = {}) {
  const r = (a) => (Array.isArray(a) ? `${Math.round(a[0])} to ${Math.round(a[1])}` : '?');
  const t = s.total ?? {};
  return [
    `extra sleep per night if the change is kept: ${r(s.perNightMin)} minutes (median ${Math.round(s.medianMin ?? 0)})`,
    `total extra sleep over the whole horizon: ${Math.round(t.lo ?? 0)} to ${Math.round(t.hi ?? 0)} ${t.unit ?? 'days'}`,
    `extra focus-ready hours on workdays over the horizon: ${r(s.focusHours)}`,
    `change in the daily energy score (0-100): ${r(s.energy)} points`,
  ].join('; ');
}

const ROUTES = { '/meal-estimate': mealEstimate, '/whatif-parse': whatifParse, '/explain': explain };

// --- http -----------------------------------------------------------------------------------
const MAX_BODY = 2_000_000;

createServer(async (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(204, {});
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, visionModel: VISION_MODEL, textModel: TEXT_MODEL });
  const handler = ROUTES[req.url];
  if (req.method !== 'POST' || !handler) return send(404, { error: 'not found' });

  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return send(413, { error: 'body too large' });
    chunks.push(chunk);
  }
  const started = Date.now();
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    const out = await handler(body);
    console.log(`${req.url} 200 ${Date.now() - started} ms`);
    send(200, out);
  } catch (e) {
    const status = e.status === 400 ? 400 : e.status === 429 ? 429 : 502;
    console.log(`${req.url} ${status} ${e.message}`);
    send(status, { error: e.message });
  }
}).listen(PORT, '0.0.0.0', () => console.log(`HealthOps AI service on :${PORT} (vision ${VISION_MODEL}, text ${TEXT_MODEL})`));

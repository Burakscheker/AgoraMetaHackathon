// Reference numbers for the HealthOps engine port.
// Every formula below is copied verbatim from demo/index.html (the two <script> blocks);
// only DOM code was removed and results are collected into JSON.
// Usage (from mobile/): node scripts/golden.mjs test/golden.json
import { writeFileSync } from "node:fs";

const OUT = {};
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

/* ===================== script 1: overview ===================== */
{
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const sdv = (a) => { const m = avg(a); return Math.sqrt(avg(a.map((x) => (x - m) ** 2))); };
  let seed = 20261205; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const N = () => { const u = R() || 1e-9, v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

  const D = [];
  for (let i = 0; i < 30; i++) D.push({ c: clamp(17.2 + N() * 1.4, 13, 20), s: clamp(24.4 + N() * .8, 22, 26.5), b: clamp(24.8 + N() * .8, 23, 27), e1: N(), e2: N(), e3: N() });
  Object.assign(D[29], { c: 19.3, s: 25.8, b: 26.3, e1: -.4 });
  Object.assign(D[26], { c: 13.5, s: 22.6, b: 24.6, e1: .5 });
  Object.assign(D[22], { c: 19, s: 25.6, b: 26, e1: -.6 });
  const mbRaw = avg(D.map((d) => d.b));
  D.forEach((d) => { d.dev = Math.abs(d.b - mbRaw); d.sl = clamp(7.6 - .16 * (d.c - 14) - .11 * (d.s - 22) - .25 * d.dev + d.e1 * .38, 4.3, 8.6); d.fo = clamp(1.1 + .6 * (d.sl - 5) + d.e2 * .35, .4, 5.5); d.en = clamp(34 + 9 * (d.sl - 5) - 7 * d.dev + d.e3 * 5, 10, 95); });

  function ols(X, y) {
    const n = y.length, k = X[0].length + 1, A = X.map((r) => [1, ...r]);
    const M = [...Array(k)].map((_, i) => [...Array(k)].map((_, j) => A.reduce((s, r) => s + r[i] * r[j], 0)));
    const inv = M.map((r, i) => [...r, ...[...Array(k)].map((_, j) => +(i == j))]);
    for (let i = 0; i < k; i++) { const p = inv[i][i]; for (let j = 0; j < 2 * k; j++) inv[i][j] /= p; for (let r = 0; r < k; r++) if (r != i) { const f = inv[r][i]; for (let j = 0; j < 2 * k; j++) inv[r][j] -= f * inv[i][j]; } }
    const I = inv.map((r) => r.slice(k)); const xty = [...Array(k)].map((_, i) => A.reduce((s, r, t) => s + r[i] * y[t], 0));
    const b = I.map((r) => r.reduce((s, v, j) => s + v * xty[j], 0)); const res = y.map((v, t) => v - A[t].reduce((s, a, j) => s + a * b[j], 0));
    const s2 = res.reduce((s, r) => s + r * r, 0) / (n - k); return { b, se: I.map((r, i) => Math.sqrt(s2 * r[i])) };
  }
  const fS = ols(D.map((d) => [d.c, d.s, d.dev]), D.map((d) => d.sl));
  const fE = ols(D.map((d) => [d.sl, d.dev]), D.map((d) => d.en));
  const fF = ols(D.map((d) => [d.sl]), D.map((d) => d.fo));
  const A0 = .3;
  const post = (mu, s0, bh, se) => { const pp = A0 / s0 ** 2, pd = 1 / se ** 2, v = 1 / (pp + pd); return { m: v * (pp * mu + pd * bh), s: Math.sqrt(v), bh, se, mu, s0 }; };
  const P = { c: post(-.10, .06, fS.b[1], fS.se[1]), s: post(-.07, .05, fS.b[2], fS.se[2]), d: post(-.2, .15, fS.b[3], fS.se[3]), Es: post(8, 3, fE.b[1], fE.se[1]), Ed: post(-5, 3, fE.b[2], fE.se[2]), F: post(.5, .2, fF.b[1], fF.se[1]) };
  const base = { c: avg(D.map((d) => d.c)), s: avg(D.map((d) => d.s)), sd: sdv(D.map((d) => d.b)), sl: avg(D.map((d) => d.sl)), fo: avg(D.map((d) => d.fo)), en: avg(D.map((d) => d.en)) };
  const DEFAULT_S = { c: 14, s: 23, r: base.sd, h: 3650, m: "sl" };
  let S = { ...DEFAULT_S };

  let SIM = null;
  function simulate() {
    seed = 777; const T = S.h, K = 48, ts = [...Array(K)].map((_, i) => i / (K - 1) * T), M = 400;
    const cum = [], cumF = [], ss = { sl: [], fo: [], en: [] };
    const out = { now: { sl: [], fo: [], en: [] }, neu: { sl: [], fo: [], en: [] } };
    const draws = [];
    for (let m = 0; m < M; m++) {
      const b = (k) => P[k].m + P[k].s * N(); const bc = b("c"), bs = b("s"), bd = b("d"), bEs = b("Es"), bEd = b("Ed"), bF = b("F");
      const a = .65 + .35 * R(), z = N(); const dv = .8 * (S.r - base.sd);
      const full = bc * (S.c - base.c) + bs * (S.s - base.s) + bd * dv;
      draws.push({ bEs, bEd, bF, a, z, full, dv });
      ss.sl.push(full * a); ss.fo.push(bF * full * a); ss.en.push((bEs * full + bEd * dv) * a);
      let cs = 0, cf = 0; for (let i = 1; i < K; i++) { const t = ts[i], w = ts[i] - ts[i - 1], ad = clamp(a + z * .12 * Math.sqrt(t / 365), 0, 1.1) * (1 - Math.exp(-t / 5)); cs += full * ad * w; cf += bF * full * ad * w * 5 / 7; }
      cum.push(cs); cumF.push(cf);
    }
    for (const tl of ["now", "neu"]) for (const mk of ["sl", "fo", "en"]) {
      const sc = { sl: 1, fo: .6, en: 6 }[mk];
      out[tl][mk] = ts.map((t) => {
        const vals = draws.map((d) => {
          const ad = tl == "neu" ? clamp(d.a + d.z * .12 * Math.sqrt(t / 365), 0, 1.1) * (1 - Math.exp(-t / 5)) : 0;
          const ds = d.full * ad, v = { sl: base.sl + ds, fo: base.fo + d.bF * ds, en: base.en + d.bEs * ds + d.bEd * d.dv * ad }[mk]; return v + N() * sc * Math.sqrt(.12 ** 2 + .18 ** 2 * t / 365);
        });
        return [pct(vals, .1), pct(vals, .25), pct(vals, .5), pct(vals, .75), pct(vals, .9)];
      });
    }
    SIM = { ts, out, ss, cum, cumF };
  }

  function parse(q) {
    q = q.toLowerCase(); const tm = q.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(pm|am)?/); let t = tm ? (+tm[1]) + (tm[2] ? +tm[2] / 60 : 0) : null; if (tm && tm[3] == "pm" && t < 12) t += 12; if (/10 years|ten years/.test(q) && tm && tm[1] == "10" && !tm[2] && !tm[3]) t = null;
    if (/caffeine|coffee|tea|espresso|latte|cola/.test(q)) S.c = clamp(t ?? 14, 12, 21);
    else if (/screen|phone|instagram|tiktok|netflix|scroll|laptop/.test(q)) S.s = clamp(t == null ? 23 : t < 12 ? t + 24 : t, 21, 26);
    else if (/bed|sleep at the same|regular|routine|same time/.test(q)) S.r = .25;
    if (/10 years?|ten years?|decade/.test(q)) S.h = 3650; else if (/year/.test(q)) S.h = 365; else if (/week/.test(q)) S.h = 14;
  }

  const P5 = [.1, .25, .5, .75, .9];
  const idx = [0, 1, 12, 24, 47];
  const scenario = (lever) => {
    S = { ...DEFAULT_S, ...lever }; simulate();
    const { ss, cum, cumF, out, ts } = SIM;
    const m = base.sl + pct(ss.sl, .5);
    const lv = m < 6 ? ["Tired", 1] : m < 6.8 ? ["Getting by", 2] : m < 7.4 ? ["Rested", 4] : ["Fully charged", 5];
    return {
      lever: { c: S.c, s: S.s, r: S.r, h: S.h },
      ss: Object.fromEntries(["sl", "fo", "en"].map((k) => [k, P5.map((p) => pct(ss[k], p))])),
      cum: P5.map((p) => pct(cum, p)),
      cumF: P5.map((p) => pct(cumF, p)),
      ts: idx.map((i) => ts[i]),
      out: Object.fromEntries(["now", "neu"].map((tl) => [tl, Object.fromEntries(["sl", "fo", "en"].map((mk) => [mk, idx.map((i) => out[tl][mk][i])]))])),
      level: lv,
    };
  };

  const realityCheck = (sel) => {
    const d = D[sel];
    const opts = [["Stopping caffeine at 14:00", P.c, 14 - d.c], ["Screens off at 23:00", P.s, 23 - d.s], ["Going to bed at your usual time", P.d, -d.dev]].map(([n, p, dx]) => ({ n, g: p.m * dx, s: Math.abs(p.s * dx) })).sort((a, b) => b.g - a.g);
    const best = opts[0], gl = Math.max(0, best.g - 1.28 * best.s), gh = best.g + 1.28 * best.s;
    const F = P.F.m, E = P.Es.m;
    return { bad: d.sl < 6, best: best.n, g: best.g, s: best.s, gl, gh, focus: [d.fo + F * gl, d.fo + F * gh], energy: [Math.min(99, d.en + E * gl), Math.min(100, d.en + E * gh)] };
  };

  const rank = [["Last coffee at 14:00", P.c.m * (14 - base.c)], ["Screens off at 23:00", P.s.m * (23 - base.s)], ["Bedtime within ±15 min", P.d.m * .8 * (.25 - base.sd)]].map(([n, g]) => [n, g * 60]).sort((a, b) => b[1] - a[1]);

  const QUESTIONS = ["Stop caffeine at 14:00?", "Screens off at 23:00?", "Same bedtime every night?", "Repeat today for 10 years?", "What if I stop coffee at 3pm for a year", "phone off at 11.30 for a week", "Netflix until 1 am?", "latte at 16:30 for ten years"];
  const parsed = QUESTIONS.map((q) => { S = { ...DEFAULT_S }; parse(q); return { q, c: S.c, s: S.s, r: S.r, h: S.h }; });

  OUT.overview = {
    nights: D.map((d) => pick(d, ["c", "s", "b", "e1", "e2", "e3", "dev", "sl", "fo", "en"])),
    fits: { fS, fE, fF },
    P,
    base,
    rank,
    reality: [16, 20, 22, 24, 26, 28, 29].map((i) => ({ day: i, ...realityCheck(i) })),
    scenarios: [scenario({}), scenario({ c: 15.5, s: 24, r: .5, h: 365 }), scenario({ c: 14, s: 23, r: .25, h: 14 }), scenario({ c: 19, s: 25.5, h: 3650 })],
    parsed,
  };
}

/* ===================== script 2: lab ===================== */
{
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const sd = (a) => { const m = avg(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const rngOf = (s0) => { let s = s0; return () => (s = s * 16807 % 2147483647) / 2147483647; };
  const gauss = (r) => { const u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };

  const WT = 62, PK = { ka: 4, vd: .6 };
  const BP = { tr: 18.2, td: 4.2, H0: .67, L0: .17, a: .12, phi: 12 };
  const KC = .011, NEED = 7.5, FL = .325, DT = 5 / 60;
  const CUR = { cups: 2, mg: 95, last: 17.2, screen: 24.55, bed: 24.8, wake: 7.5, light: 5, ex: 1, th: 5 };
  const SUG = { cups: 2, mg: 95, last: 14, screen: 23, bed: 23.5, wake: 7.5, light: 20, ex: 3, th: 5 };

  const doses = (p, day, j) => { const n = p.cups, out = []; for (let i = 0; i < n; i++) { const t = n == 1 ? p.last : 9 + (p.last - 9) * i / (n - 1); out.push({ t: day * 24 + t + (i == n - 1 ? j : 0), mg: p.mg }); } return out; };
  const conc = (t, D, th) => { const ke = Math.LN2 / th; let c = 0; for (const d of D) { const u = t - d.t; if (u > 0) c += d.mg / (PK.vd * WT) * PK.ka / (PK.ka - ke) * (Math.exp(-ke * u) - Math.exp(-PK.ka * u)); } return c; };
  const phase = (p) => BP.phi + Math.min(1.5, .3 * Math.max(0, p.screen - 21)) - Math.min(1, .5 * p.light / 30);
  const Cp = (t, ph) => Math.sin(2 * Math.PI * (t - ph) / 24);
  function sim(p, days, r) {
    const ph = phase(p), out = [], tr = []; let S0 = .3, t = p.wake, D = [], asleep = false, on = 0, wk = p.wake, k = 0, bed = p.bed, ft = 0;
    const plan = (k) => { const jb = r ? gauss(r) * .4 : 0, jc = r ? gauss(r) * .35 : 0; bed = k * 24 + p.bed + jb; D = D.concat(doses(p, k, jc)).filter((d) => d.t > k * 24 - 30); };
    plan(0); let rec = {};
    while (k < days) {
      const c = conc(t, D, p.th), H = BP.H0 + BP.a * Cp(t, ph), L = BP.L0 + BP.a * Cp(t, ph), Se = S0 - KC * c;
      if (!asleep) {
        const al = (H - Se) - .12 * Math.exp(-(t - wk) / .6); if (t >= wk) ft += clamp((al - .25) / .15, 0, 1) * DT;
        if (k == days - 1) tr.push([t, Se, H, L, c, al, 0]);
        S0 += (1 - S0) * (1 - Math.exp(-DT / BP.tr)) * (1 + .04 * p.ex / 7 * 3);
        if (t >= bed && (Se >= H || t >= bed + 3)) { asleep = true; on = Math.max(t, bed + 1 / 6); rec = { bed, on, mgBed: conc(bed, D, p.th) * PK.vd * WT, lat: on - bed }; }
      } else {
        if (k == days - 1) tr.push([t, Se, H, L, c, null, 1]); S0 *= Math.exp(-DT / BP.td); const alarm = (k + 1) * 24 + p.wake;
        if (t >= alarm || (S0 <= L && t > on + 5)) { asleep = false; wk = t; rec.wake = t; rec.tst = t - on; rec.focus = ft; out.push(rec); ft = 0; k++; if (k < days) plan(k); }
      }
      t += DT;
    }
    return { n: out, tr };
  }
  function arm(p, r) {
    const res = sim(p, 16, r).n.slice(2); let debt = 0;
    return res.map((d) => {
      const tst = d.tst + (r ? gauss(r) * .6 : 0); debt = Math.max(0, debt * .8 + (NEED - tst));
      return { ...d, tst, debt, rhr: 60.5 + .55 * debt - .5 * p.ex + (r ? gauss(r) * .8 : 0), hrv: 52 - 1.7 * debt + 1.6 * p.ex + (r ? gauss(r) * 2.5 : 0) };
    });
  }
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + .3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x)); }

  const lab = (cur, chg, seedN) => {
    const RA = sim(cur, 4, null), RB = sim(chg, 4, null), A = RA.n[3], B = RB.n[3];
    const r = rngOf(seedN * 7919 + 1); const XA = arm(cur, r); const r2 = rngOf(seedN * 104729 + 3); const XB = arm(chg, r2); const EA = arm(cur, null), EB = arm(chg, null);
    const ma = avg(EA.map((d) => d.tst)), mb = avg(EB.map((d) => d.tst)), fa = avg(EA.map((d) => d.focus)), fb = avg(EB.map((d) => d.focus));
    const ta = XA.map((d) => d.tst), tb = XB.map((d) => d.tst), diff = avg(tb) - avg(ta), se = Math.sqrt(sd(ta) ** 2 / ta.length + sd(tb) ** 2 / tb.length), ci = [diff - 2.05 * se, diff + 2.05 * se];
    const pooled = Math.sqrt((sd(ta) ** 2 + sd(tb) ** 2) / 2), dz = diff / pooled, pb = .5 * (1 + erf(diff / se / Math.SQRT2));
    const rr = rngOf(99), M = 300, yrs = [...Array(41)].map((_, i) => i / 4), Q = yrs.map(() => []);
    for (let m = 0; m < M; m++) { const eff = diff + se * gauss(rr), a0 = .6 + .4 * rr(), z = gauss(rr); let cum = 0; yrs.forEach((y, i) => { if (i) { const ad = clamp(a0 + z * .15 * Math.sqrt(y), 0, 1); cum += eff * ad * 365 / 4; } Q[i].push(cum / 24); }); }
    const pq = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; }; const PQ = Q.map((a) => [pq(a, .1), pq(a, .25), pq(a, .5), pq(a, .75), pq(a, .9)]);
    const night = (d) => pick(d, ["bed", "on", "mgBed", "lat", "wake", "tst", "focus"]);
    const day = (d) => pick(d, ["bed", "on", "mgBed", "lat", "wake", "tst", "focus", "debt", "rhr", "hrv"]);
    return {
      seed: seedN, cur, chg, A: night(A), B: night(B),
      trLen: [RA.tr.length, RB.tr.length], trFirst: RB.tr[0], trMid: RB.tr[150],
      XA: XA.map(day), XB: XB.map(day), EA: EA.map(day), EB: EB.map(day),
      kpi: { ma, mb, fa, fb },
      exp: { diff, se, ci, pooled, dz, pb },
      cloud: { at5y: PQ[20], at10y: PQ.at(-1) },
    };
  };

  const DA = doses(CUR, 0, 0), DB = doses(SUG, 0, 0);
  const custom = { cups: 3, mg: 150, last: 16, screen: 25, bed: 24, wake: 7, light: 0, ex: 0, th: 7 };
  OUT.lab = {
    plans: { cur: CUR, sug: SUG, custom },
    phase: { cur: phase(CUR), sug: phase(SUG), custom: phase(custom) },
    doses: { cur: DA, sug: DB, custom: doses(custom, 1, .2) },
    curve: [6, 9.5, 12, 17.2, 20, 24.8, 29].map((t) => ({ t, cur: conc(t, DA, CUR.th) * PK.vd * WT, sug: conc(t, DB, SUG.th) * PK.vd * WT })),
    erf: [-2, -0.5, 0, 0.3, 1, 2.5].map((x) => [x, erf(x)]),
    runs: [lab(CUR, SUG, 13), lab(CUR, SUG, 14), lab(CUR, custom, 13)],
  };
}

const json = JSON.stringify(OUT, null, 1);
if (process.argv[2]) writeFileSync(process.argv[2], json + "\n");
else process.stdout.write(json + "\n");

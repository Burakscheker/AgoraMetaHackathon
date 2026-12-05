// The engine must reproduce demo/index.html number for number.
// golden.json comes from scripts/golden.mjs, which runs the demo's own formulas verbatim.
// Run with `npm test` (Node 23.6+ runs the TypeScript engine directly).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as E from '../src/engine/index.ts';

const G = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url), 'utf8'));
const P5 = [0.1, 0.25, 0.5, 0.75, 0.9];
const IDX = [0, 1, 12, 24, 47];

/** Deep compare; numbers within 1e-9 relative. Only keys present in `expected` are checked. */
function close(actual, expected, path = '$') {
  if (typeof expected === 'number') {
    assert.equal(typeof actual, 'number', `${path}: expected a number, got ${actual}`);
    const tol = 1e-9 * Math.max(1, Math.abs(expected));
    assert.ok(Math.abs(actual - expected) <= tol, `${path}: ${actual} != ${expected}`);
  } else if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${path}: expected an array`);
    assert.equal(actual.length, expected.length, `${path}: length`);
    expected.forEach((e, i) => close(actual[i], e, `${path}[${i}]`));
  } else if (expected !== null && typeof expected === 'object') {
    for (const k of Object.keys(expected)) close(actual?.[k], expected[k], `${path}.${k}`);
  } else {
    assert.equal(actual, expected, path);
  }
}

const nights = E.eceNights();
const model = E.fitPersonal(nights);

test('persona: Ece’s 30 synthetic nights', () => close(nights, G.overview.nights, 'nights'));

test('personal fit: regressions, posteriors, baseline', () => {
  close(model.fits, G.overview.fits, 'fits');
  close(model.P, G.overview.P, 'P');
  close(model.base, G.overview.base, 'base');
});

test('ranking of single changes', () => {
  close(
    E.rankChanges(model).map((r) => [r.label, r.minutes]),
    G.overview.rank,
    'rank',
  );
});

test('reality check for bad and good days', () => {
  for (const g of G.overview.reality) {
    const { day, ...want } = g;
    close(E.realityCheck(model, nights[day]), want, `reality[${day}]`);
  }
});

test('what-if simulation: four scenarios', () => {
  G.overview.scenarios.forEach((g, n) => {
    const run = E.simulateWhatIf(model, g.lever);
    const level = E.sleepLevel(model, run);
    close(
      {
        ss: Object.fromEntries(['sl', 'fo', 'en'].map((k) => [k, P5.map((p) => E.pct(run.ss[k], p))])),
        cum: P5.map((p) => E.pct(run.cum, p)),
        cumF: P5.map((p) => E.pct(run.cumF, p)),
        ts: IDX.map((i) => run.ts[i]),
        out: Object.fromEntries(['now', 'neu'].map((tl) => [tl, Object.fromEntries(['sl', 'fo', 'en'].map((mk) => [mk, IDX.map((i) => run.out[tl][mk][i])]))])),
        level: [level.name, level.score],
      },
      { ss: g.ss, cum: g.cum, cumF: g.cumF, ts: g.ts, out: g.out, level: g.level },
      `scenario[${n}]`,
    );
  });
});

test('rule-based question parser', () => {
  for (const g of G.overview.parsed) {
    const lever = E.parseWhatIf(g.q, E.defaultLever(model));
    close(lever, { c: g.c, s: g.s, r: g.r, h: g.h }, `parse(${g.q})`);
  }
});

test('lab: phase, doses, caffeine curve, erf', () => {
  const { plans } = G.lab;
  close(
    { cur: E.phase(plans.cur), sug: E.phase(plans.sug), custom: E.phase(plans.custom) },
    G.lab.phase,
    'phase',
  );
  close(
    { cur: E.doses(plans.cur, 0, 0), sug: E.doses(plans.sug, 0, 0), custom: E.doses(plans.custom, 1, 0.2) },
    G.lab.doses,
    'doses',
  );
  const DA = E.doses(plans.cur, 0, 0),
    DB = E.doses(plans.sug, 0, 0);
  close(
    G.lab.curve.map(({ t }) => ({ t, cur: E.conc(t, DA, plans.cur.th) * E.PK.vd * E.WT, sug: E.conc(t, DB, plans.sug.th) * E.PK.vd * E.WT })),
    G.lab.curve,
    'curve',
  );
  close(
    G.lab.erf.map(([x]) => [x, E.erf(x)]),
    G.lab.erf,
    'erf',
  );
});

test('lab: two-process runs, 14-day arms, experiment stats, ten-year cloud', () => {
  for (const g of G.lab.runs) {
    const run = E.runLab(g.cur, g.chg, g.seed);
    const k = E.labKpis(run);
    const exp = E.compareArms(
      run.XA.map((d) => d.tst),
      run.XB.map((d) => d.tst),
    );
    const cloud = E.tenYearCloud(exp.diff, exp.se);
    close(
      {
        A: run.A,
        B: run.B,
        trLen: [run.traceA.length, run.traceB.length],
        trFirst: run.traceB[0],
        trMid: run.traceB[150],
        XA: run.XA,
        XB: run.XB,
        EA: run.EA,
        EB: run.EB,
        kpi: { ma: k.sleepNow, mb: k.sleepChanged, fa: k.focusNow, fb: k.focusChanged },
        exp: { diff: exp.diff, se: exp.se, ci: exp.ci, pooled: exp.pooled, dz: exp.dz, pb: exp.pHelps },
        cloud: { at5y: cloud.q[20], at10y: cloud.q[40] },
      },
      { ...g, seed: undefined, cur: undefined, chg: undefined },
      `lab(seed ${g.seed})`,
    );
  }
});

test('formatting helpers', () => {
  assert.equal(E.hm(24.55), '00:33');
  assert.equal(E.hm(17.2), '17:12');
  assert.equal(E.hm(23.999), '00:00');
  assert.equal(E.dur(6.5), '6 h 30 min');
  assert.equal(E.smin(-12.4), '−12 min');
});

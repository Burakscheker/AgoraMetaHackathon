/** Where every number in the lab comes from (shown on the Lab screen and in the README). */
export const SOURCES: readonly { panel: string; model: string; source: string }[] = [
  {
    panel: 'Caffeine in the body',
    model: 'C(t) = D·ka/(Vd·W·(ka−ke))·(e^−ke·t − e^−ka·t); ka 4 /h, Vd 0.6 L/kg, W 62 kg, t½ 5 h (slider 2–10 h)',
    source: 'Mean half-life about 5 h with wide individual range: Nehlig A., Pharmacological Reviews, 2018',
  },
  {
    panel: 'Caffeine → sleep',
    model: 'Effective pressure S − 0.011·C (mg/L); assumed, calibrated so 400 mg six hours before bed delays sleep about an hour',
    source: 'Drake C. et al., J Clin Sleep Med, 2013: caffeine 6 h before bed still reduced sleep by more than an hour',
  },
  {
    panel: 'Sleep pressure and clock',
    model: 'S rises 1−(1−S)e^−t/18.2 awake, falls S·e^−t/4.2 asleep; H = 0.67 + 0.12·C(t), L = 0.17 + 0.12·C(t)',
    source: 'Borbély A., Human Neurobiology, 1982; Daan S., Beersma D., Borbély A., Am J Physiol, 1984',
  },
  {
    panel: 'Evening screens',
    model: 'Clock delay 0.3 h per screen hour after 21:00, max 1.5 h; assumed size',
    source: 'Chang A.-M. et al., PNAS, 2015: evening e-reader use delayed melatonin and sleep',
  },
  {
    panel: 'Morning daylight',
    model: 'Clock advance 0.5 h per 30 min of morning light, max 1 h; assumed size',
    source: 'Khalsa S.B.S. et al., J Physiol, 2003: human phase response curve to light',
  },
  {
    panel: 'Focus and energy',
    model: 'Alertness = (H − S) − 0.12·e^−(t−wake)/0.6 (sleep inertia); focus hours = time-weighted share of alertness between 0.25 and 0.40 (line at 0.325)',
    source: 'Åkerstedt T., Folkard S., Chronobiology International, 1997: three-process model of alertness',
  },
  {
    panel: 'Recovery',
    model: 'Debt = 0.8·debt + (7.5 h need − sleep); RHR +0.55 bpm and HRV −1.7 ms per hour of debt; assumed sizes',
    source: 'Direction from sleep-restriction studies; sizes are demo calibrations',
  },
  {
    panel: 'Experiment',
    model: 'Two arms × 14 nights, bedtime and caffeine jitter, ±36 min night-to-night noise; Welch 95% interval, Cohen’s d',
    source: 'Standard n-of-1 analysis; simulated, not measured',
  },
];

export const DISCLAIMER = 'A forecast range, not a health promise. Habits only: no drugs, no doses, no diagnosis. Not medical advice.';

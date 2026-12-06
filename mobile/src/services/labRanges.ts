import type { LabId } from './labs';

/**
 * What the blood-test screen explains for each value: the standard range the score uses, a stricter
 * optimal range, what the value means and next steps with how strong the evidence is. Written here
 * by hand from the guidelines named in `source`; nothing on this screen is written by a model except
 * the checked summary. The server's summary check (server/lib/labs/markers.ts RANGE_LIMITS) allows
 * the limits used here.
 */

export type Evidence = 'strong' | 'moderate' | 'limited';

export const EVIDENCE_LABEL: Record<Evidence, string> = { strong: 'Strong evidence', moderate: 'Moderate evidence', limited: 'Limited evidence' };

export interface NextStep {
  text: string;
  evidence: Evidence;
}

export interface LabGuide {
  /** One line: what the test measures. */
  what: string;
  /** The standard range, as shown. */
  standard: string;
  /** The stricter range, as shown. */
  optimal: string;
  /** Whether higher is better (HDL) or lower is better (the rest). */
  higherIsBetter: boolean;
  /** The scale of the range bar and the bands on it, in the value's unit. */
  scale: [number, number];
  standardBand: [number, number];
  optimalBand: [number, number];
  /** What the value means, by status. */
  meaning: { optimal: string; normal: string; borderline: string; risk: string };
  steps: NextStep[];
  source: string;
}

const SUGAR_STEPS: NextStep[] = [
  { text: 'Move most days: about 150 minutes a week of brisk walking or similar.', evidence: 'strong' },
  { text: 'If you carry extra weight, losing 5–7% of it lowers blood sugar.', evidence: 'strong' },
  { text: 'Swap sugary drinks and white bread for water, whole grains and legumes.', evidence: 'moderate' },
  { text: 'Sleep 7–9 hours; short sleep raises blood sugar the next day.', evidence: 'moderate' },
];

export const LAB_GUIDE: Record<LabId, LabGuide> = {
  glucose_fasting: {
    what: 'Sugar in your blood after not eating for 8 hours or more.',
    standard: '70–99 mg/dL',
    optimal: '72–90 mg/dL',
    higherIsBetter: false,
    scale: [60, 140],
    standardBand: [70, 99],
    optimalBand: [72, 90],
    meaning: {
      optimal: 'Your body handles sugar well after a fast.',
      normal: 'In the normal range. Slightly above the optimal band, which is common and not a concern on its own.',
      borderline: 'In the prediabetes range (100–125). This is the stage where habits make the biggest difference.',
      risk: 'In the diabetes range (126 or more). One test is not a diagnosis: your doctor will want to repeat it.',
    },
    steps: SUGAR_STEPS,
    source: 'American Diabetes Association, Standards of Care',
  },
  hba1c: {
    what: 'Your average blood sugar over the last 2–3 months.',
    standard: 'under 5.7%',
    optimal: 'under 5.4%',
    higherIsBetter: false,
    scale: [4, 8],
    standardBand: [4, 5.7],
    optimalBand: [4, 5.4],
    meaning: {
      optimal: 'Your average blood sugar over the past months is low and steady.',
      normal: 'In the normal range, near its upper part. Worth keeping an eye on at your next test.',
      borderline: 'In the prediabetes range (5.7–6.4%). Habits can bring this back down.',
      risk: 'In the diabetes range (6.5% or more). Talk to your doctor; they will confirm it with a second test.',
    },
    steps: SUGAR_STEPS,
    source: 'American Diabetes Association, Standards of Care',
  },
  ldl: {
    what: '"Bad" cholesterol: the kind that builds up in artery walls.',
    standard: 'under 130 mg/dL',
    optimal: 'under 100 mg/dL',
    higherIsBetter: false,
    scale: [50, 200],
    standardBand: [50, 130],
    optimalBand: [50, 100],
    meaning: {
      optimal: 'In the optimal range. Lower LDL over the years means less plaque in your arteries.',
      normal: 'Near optimal. Fine for most people; your doctor may aim lower if you have other risk factors.',
      borderline: 'Borderline high (130–159). Over years this adds to heart and artery risk, so it is worth bringing down.',
      risk: 'High (160 or more). Talk to your doctor: they will look at your overall heart risk and options.',
    },
    steps: [
      { text: 'Cut saturated fat (fatty meat, butter, cheese, pastries) and use olive oil, nuts and fish instead.', evidence: 'strong' },
      { text: 'Eat more soluble fibre: oats, beans, lentils, chickpeas and fruit.', evidence: 'moderate' },
      { text: 'If it stays high, ask your doctor whether medicine makes sense for you.', evidence: 'strong' },
      { text: 'Regular exercise helps a little on its own and more with diet changes.', evidence: 'limited' },
    ],
    source: 'NCEP ATP III; American Heart Association',
  },
  hdl: {
    what: '"Good" cholesterol: it carries cholesterol away from the arteries.',
    standard: '40+ mg/dL (50+ for women)',
    optimal: '60+ mg/dL',
    higherIsBetter: true,
    scale: [20, 90],
    standardBand: [40, 90],
    optimalBand: [60, 90],
    meaning: {
      optimal: 'High enough to count as protective.',
      normal: 'In the normal range. Higher tends to go with lower heart risk, but raising it is less important than lowering LDL.',
      borderline: 'On the low side. Low HDL often travels with high triglycerides and too little activity.',
      risk: 'Low (under 40). This adds to heart risk; activity and not smoking are the main ways to raise it.',
    },
    steps: [
      { text: 'Aerobic exercise most days: walking fast, cycling, swimming.', evidence: 'moderate' },
      { text: 'If you smoke, stopping raises HDL within weeks.', evidence: 'moderate' },
      { text: 'Fewer refined carbs and sugar; olive oil and nuts instead.', evidence: 'limited' },
    ],
    source: 'NCEP ATP III',
  },
  triglycerides: {
    what: 'Fat in your blood; it rises with sugar, refined carbs and alcohol.',
    standard: 'under 150 mg/dL',
    optimal: 'under 100 mg/dL',
    higherIsBetter: false,
    scale: [40, 260],
    standardBand: [40, 150],
    optimalBand: [40, 100],
    meaning: {
      optimal: 'In the optimal range.',
      normal: 'In the normal range, above the optimal band.',
      borderline: 'Borderline high (150–199). This responds quickly to changes in what you eat and drink.',
      risk: 'High (200 or more). Talk to your doctor, especially together with your cholesterol results.',
    },
    steps: [
      { text: 'Cut sugar, sweet drinks and white flour; these raise triglycerides most.', evidence: 'strong' },
      { text: 'Drink less alcohol, or none.', evidence: 'strong' },
      { text: 'Eat oily fish (salmon, sardines, mackerel) twice a week.', evidence: 'moderate' },
      { text: 'Exercise regularly; it lowers triglycerides within weeks.', evidence: 'moderate' },
    ],
    source: 'American Heart Association scientific statement on triglycerides',
  },
};

/** In the optimal range. Matches server/lib/labs/markers.ts isOptimal. */
export function isOptimal(id: LabId, v: number): boolean {
  switch (id) {
    case 'glucose_fasting':
      return v >= 72 && v <= 90;
    case 'hba1c':
      return v < 5.4;
    case 'ldl':
      return v < 100;
    case 'hdl':
      return v >= 60;
    case 'triglycerides':
      return v < 100;
  }
}

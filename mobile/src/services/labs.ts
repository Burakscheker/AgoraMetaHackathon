import * as DocumentPicker from 'expo-document-picker';

import { daysAgo } from '@/lib/dates';
import { n0, n1 } from '@/lib/format';

import { apiPost, SERVER_URL } from './api';
import { isOptimal } from './labRanges';

/**
 * Blood tests. The person uploads a lab report as a PDF; five values earn up to 50 points for 365
 * days (rules in server/lib/scoring/lab.ts). The server's /api/lab-read reads the PDF with a reader
 * agent and checks every value with a second agent (validation2) and against the report text; only
 * values that pass come back. Without a server, readLab() returns a sample marked `sample: true`.
 * Reading a test does not change the score yet.
 */

export type LabId = 'glucose_fasting' | 'hba1c' | 'ldl' | 'hdl' | 'triglycerides';
export type LabStatus = 'normal' | 'borderline' | 'risk';

export interface LabValue {
  id: LabId;
  label: string;
  value: number;
  /** "94 mg/dL", "5.4%". */
  display: string;
  status: LabStatus;
  /** Also in the stricter optimal range (services/labRanges.ts). */
  optimal: boolean;
  points: number;
  /** The earlier result the report prints for this test, checked like the value; absent if none. */
  previous?: number;
}

export interface LabResult {
  /** Test date, yyyy-mm-dd. */
  date: string;
  fasting: boolean;
  validDays: number;
  values: LabValue[];
  points: { upload: number; values: number; improvement: number; total: number; max: number };
  firstTest: boolean;
  tip: { title: string; body: string } | null;
  /** True while there is no reading service: the values are an example, not the person's. */
  sample: boolean;
  fileName: string | null;
  /** Values the agents found but could not confirm, with the reason: not used. */
  rejected: { label: string; reason: string }[];
  /** The overall picture in two or three sentences. */
  summary: string;
  /** 'agents': written by the reader agent and checked by validation2; 'app': written by the app from the values. */
  summaryBy: 'agents' | 'app';
}

export const LAB_STATUS_LABEL: Record<LabStatus, string> = { normal: 'Normal', borderline: 'Borderline', risk: 'Risk' };

/** Points per value and the caps, as server/lib/scoring/config.ts. */
export const LAB_POINTS = { normal: 6, borderline: 3, risk: 0, upload: 10, improvementEach: 5, improvementMax: 10, max: 50, validDays: 365 } as const;

/** Reference ranges used by the server's lab score. Glucose and triglycerides assume fasting. */
export function classify(id: LabId, v: number): LabStatus {
  switch (id) {
    case 'glucose_fasting':
      return v < 100 ? 'normal' : v < 126 ? 'borderline' : 'risk';
    case 'hba1c':
      return v < 5.7 ? 'normal' : v < 6.5 ? 'borderline' : 'risk';
    case 'ldl':
      return v < 130 ? 'normal' : v < 160 ? 'borderline' : 'risk';
    case 'hdl':
      return v >= 40 ? 'normal' : 'risk';
    case 'triglycerides':
      return v < 150 ? 'normal' : v < 200 ? 'borderline' : 'risk';
  }
}

const value = (id: LabId, label: string, v: number, display: string, previous?: number): LabValue => {
  const status = classify(id, v);
  return { id, label, value: v, display, status, optimal: isOptimal(id, v), points: LAB_POINTS[status], ...(previous === undefined ? {} : { previous }) };
};

const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** The summary when the agents' one is missing or failed a check: counts and what to look at first. */
export function summaryOf(values: LabValue[]): string {
  const off = values.filter((v) => v.status !== 'normal');
  const optimal = values.filter((v) => v.optimal);
  const parts = [
    `${values.length - off.length} of ${values.length} values are in the normal range${optimal.length ? `, ${optimal.length} of them also in the optimal range` : ''}.`,
  ];
  if (off.length) parts.push(`${list(off.map((v) => v.label))} ${off.length === 1 ? 'deserves' : 'deserve'} attention first.`);
  else if (optimal.length < values.length) parts.push(`${list(values.filter((v) => !v.optimal).map((v) => v.label))} could still move toward optimal.`);
  return parts.join(' ');
}

function sampleLab(fileName: string | null): LabResult {
  const values = [
    value('glucose_fasting', 'Fasting glucose', 94, '94 mg/dL'),
    value('hba1c', 'HbA1c', 5.4, `${n1(5.4)}%`),
    value('ldl', 'LDL cholesterol', 142, '142 mg/dL', 151),
    value('hdl', 'HDL cholesterol', 48, '48 mg/dL'),
    value('triglycerides', 'Triglycerides', 160, '160 mg/dL'),
  ];
  const fromValues = values.reduce((s, v) => s + v.points, 0);
  return {
    date: daysAgo(7),
    fasting: true,
    validDays: LAB_POINTS.validDays,
    values,
    points: { upload: LAB_POINTS.upload, values: fromValues, improvement: 0, total: LAB_POINTS.upload + fromValues, max: LAB_POINTS.max },
    firstTest: true,
    tip: {
      title: 'Watch your meals',
      body: 'LDL and triglycerides are borderline: meals with less saturated fat and sugar help these values.',
    },
    sample: true,
    fileName,
    rejected: [],
    summary: summaryOf(values),
    summaryBy: 'app',
  };
}

export interface PickedFile {
  name: string;
  uri: string;
  size: number | null;
}

/** Opens the file picker for a PDF; null if the person cancels. */
export async function pickLabPdf(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  return { name: a.name, uri: a.uri, size: a.size ?? null };
}

/** The largest PDF sent to the server. */
const MAX_PDF_BYTES = 5_000_000;

interface LabReadResponse {
  date: string | null;
  fasting: 'yes' | 'no' | 'unknown';
  values: { id: LabId; label: string; value: number; unit: 'mg/dL' | '%'; previous?: number }[];
  rejected: { id: LabId; label: string; reason: string }[];
  /** Checked by validation2 and against the values; null if it failed a check (older servers leave it out). */
  summary?: string | null;
}

/** The picked file as base64 (web: a blob: URL, native: a file:// URI; fetch reads both). */
async function toBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  if (blob.size > MAX_PDF_BYTES) throw new Error(`The PDF is larger than ${MAX_PDF_BYTES / 1_000_000} MB. Upload the report the lab sent.`);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
}

function tipFor(values: LabValue[]): LabResult['tip'] {
  const off = values.filter((v) => v.status !== 'normal');
  if (off.length === 0) return values.length ? { title: 'All in range', body: 'Every value we could read is in the normal range. Keep it up.' } : null;
  const names = off.map((v) => v.label).join(', ');
  return { title: 'Worth a look', body: `${names} ${off.length === 1 ? 'is' : 'are'} outside the normal range. Talk to your doctor about it.` };
}

/** Reads the report: the server's reader and validation2 agents, or the sample without a server. */
export async function readLab(file: PickedFile | null): Promise<LabResult> {
  if (!SERVER_URL || !file) return sampleLab(file?.name ?? null);
  const pdf = await toBase64(file.uri);
  const res = await apiPost<LabReadResponse>('/lab-read', { pdf });
  if (res.values.length === 0) {
    const why = res.rejected.length ? ` ${res.rejected.map((r) => `${r.label}: ${r.reason}`).join(' ')}` : '';
    throw new Error(`No glucose, HbA1c or cholesterol values could be read and checked in this PDF.${why}`);
  }
  const values = res.values.map((v) => value(v.id, v.label, v.value, v.unit === '%' ? `${n1(v.value)}%` : `${n0(v.value)} mg/dL`, v.previous));
  const fromValues = values.reduce((s, v) => s + v.points, 0);
  return {
    date: res.date ?? daysAgo(0),
    fasting: res.fasting === 'yes',
    validDays: LAB_POINTS.validDays,
    values,
    points: { upload: LAB_POINTS.upload, values: fromValues, improvement: 0, total: LAB_POINTS.upload + fromValues, max: LAB_POINTS.max },
    firstTest: true,
    tip: tipFor(values),
    sample: false,
    fileName: file.name,
    rejected: res.rejected.map(({ label, reason }) => ({ label, reason })),
    summary: res.summary || summaryOf(values),
    summaryBy: res.summary ? 'agents' : 'app',
  };
}

// The last result, for the result screen after navigation (not stored yet).
let last: LabResult | null = null;
export const setLastLab = (r: LabResult) => {
  last = r;
};
export const lastLab = () => last;

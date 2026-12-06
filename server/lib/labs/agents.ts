import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { z } from "zod";
import { ApiError } from "../http.ts";
import { completeStructured } from "../llm/structured.ts";
import { focusText, LAB_IDS, MARKERS, ReaderSchema, SummaryCheckSchema, SummarySchema, summaryNumbersOk, ValidatorSchema, type CheckedValue, type ReaderOutput } from "./markers.ts";

/**
 * Blood-test PDF → values, with two agents that use their own keys:
 *  - the reader (LAB_READER_API_KEY) finds the five values in the report text;
 *  - validation2 (LAB_VALIDATOR_API_KEY) reads the same text again and confirms or rejects each one.
 * markers.ts then checks every number against the text itself; a value is used only if both pass.
 * Without their own keys the agents fall back to the server's shared key.
 */

/** Characters of report text sent to a model; longer reports are cut to the lines around the five tests (focusText). */
const MAX_TEXT = 14_000;
const MAX_PAGES = 10;

/** The PDF's own text, or null when it has none (a scan): then transcribeScan reads the pages. */
export async function pdfText(bytes: Uint8Array): Promise<string | null> {
  let text: string;
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > MAX_PAGES) throw new ApiError(400, "TOO_MANY_PAGES", `The report has ${pdf.numPages} pages; upload one of up to ${MAX_PAGES} pages.`);
    const res = await extractText(pdf, { mergePages: false });
    text = (res.text as string[]).join("\n");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "BAD_PDF", "Could not open the PDF. Upload the report as the lab sent it.");
  }
  text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) return null;
  return focusText(text, MAX_TEXT);
}

const ScanSchema = z.object({ text: z.string() });

/**
 * A scanned report: the reader model copies the pages out as plain text, which then goes through the
 * same reader, validator and number checks as a text PDF (the checks compare against this copy).
 */
export async function transcribeScan(base64: string): Promise<string> {
  const { data } = await completeStructured({
    name: "lab_scan_transcript",
    agent: "reader",
    schema: ScanSchema,
    maxTokens: 3000,
    timeoutMs: 60_000,
    messages: [
      {
        role: "system",
        content: "You copy the text of a scanned blood-test report exactly as printed, line by line, table rows on one line each, numbers and units unchanged. Do not add, correct or explain anything. Answer with a JSON object only: {\"text\": \"...\"}.",
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Copy this report's text." },
          { type: "file", file: { filename: "report.pdf", file_data: `data:application/pdf;base64,${base64}` } },
        ],
      },
    ],
  });
  const text = data.text.replace(/[ \t]+/g, " ").trim();
  if (text.length < 40) throw new ApiError(422, "NO_TEXT", "Could not read this scan. Upload the PDF the lab sent, or a sharper scan.");
  return focusText(text, MAX_TEXT);
}

const names = LAB_IDS.map((id) => `- ${id}: ${MARKERS[id].label} (${MARKERS[id].aliases.slice(0, 3).join(", ")})`).join("\n");

const READER_SYSTEM = `You read blood-test reports (Turkish or English) and copy out these values only:
${names}

Rules:
- printed: the number only, exactly as printed (keep a comma decimal as a comma), without the unit. unit: the unit as printed. line: the whole report line it is on.
- Only the patient's result: never the reference range, the previous result or a limit.
- If a value is not in the report, leave it out. Never guess or calculate one.
- previous: if the report also prints an earlier result for the same test (a "previous result" / "önceki sonuç" column or line), copy that number exactly as printed; otherwise "".
- date: the sample/collection date as yyyy-mm-dd, or "" if not printed.
- fasting: "yes" if the report says fasting/açlık, "no" if it says not fasting/tok, otherwise "unknown".
Answer with a JSON object only.`;

const VALIDATOR_SYSTEM = `You are validation2: you check another agent's reading of a blood-test report. You get the report text and the values it read. For each value, look at the report yourself and decide:
- "confirmed": the report prints exactly this number with this unit as the patient's result for this test.
- "wrong": the report has this test but the number or unit is different, or it was taken from the reference range, a previous result or another test.
- "not_in_report": the report does not have this test.
Also check the earlier result the reader gave (previous): "confirmed" only if the report prints exactly that number as this test's earlier result, "wrong" if it does not, "none" if previous is empty.
Be strict: when unsure, it is not confirmed. Give one short reason each. Answer with a JSON object only.`;

export async function readReport(text: string): Promise<{ reader: ReaderOutput; model: string }> {
  const { data, model } = await completeStructured({
    name: "lab_reader",
      agent: "reader",
    schema: ReaderSchema,
    apiKey: process.env.LAB_READER_API_KEY || undefined,
    maxTokens: 900,
    messages: [
      { role: "system", content: READER_SYSTEM },
      { role: "user", content: `Report text:\n"""\n${text}\n"""` },
    ],
  });
  return { reader: data, model };
}

export async function validateReading(text: string, reader: ReaderOutput) {
  if (reader.values.length === 0) return { data: { checks: [] }, model: "" };
  const found = reader.values.map((v) => ({ id: v.id, printed: v.printed, unit: v.unit, line: v.line, previous: v.previous }));
  return completeStructured({
    name: "lab_validation2",
      agent: "verifier",
    schema: ValidatorSchema,
    apiKey: process.env.LAB_VALIDATOR_API_KEY || undefined,
    maxTokens: 700,
    messages: [
      { role: "system", content: VALIDATOR_SYSTEM },
      { role: "user", content: `Report text:\n"""\n${text}\n"""\n\nValues the reader found:\n${JSON.stringify(found, null, 1)}` },
    ],
  });
}

const SUMMARY_SYSTEM = `You write a short, plain-English overview of someone's blood test for a wellness app. You get the values that were already checked, each with its status against the standard range, whether it is also in the optimal range, and the change since the earlier test when the report printed one.
Rules:
- Two or three sentences, under 70 words. Mention which values are fine and which one or two deserve attention first.
- Use only the numbers you are given; do not add any other number, percentage or risk figure.
- Talk about a change (improved, worse, down, up) only for a test whose previous is given; previous null means there is no earlier result, so say nothing about change for it.
- No diagnosis, no medicine or dose, no supplements. You may suggest talking to a doctor.
- Do not call anything dangerous or alarming; be calm and factual.
Answer with a JSON object only.`;

const SUMMARY_CHECK_SYSTEM = `You are validation2: you check a short summary of a blood test against the checked values it was written from. It is ok only if every number and every status in it matches the values, it claims a change (improved, worse, up, down) only for tests whose previous is not null and in the right direction, it names no diagnosis, medicine, dose or supplement, and it does not exaggerate. List each problem in a few words. Answer with a JSON object only.`;

export interface SummaryInput extends CheckedValue {
  status: "normal" | "borderline" | "risk";
  optimal: boolean;
}

/**
 * The overall summary: the reader agent writes it, validation2 checks it, and every number in it
 * must be one of the values or a range limit. Null when any check fails; the app then writes its own.
 */
export async function summarize(values: SummaryInput[]): Promise<string | null> {
  if (values.length === 0) return null;
  const facts = values.map((v) => ({
    test: v.label,
    value: `${v.value} ${v.unit}`,
    status: v.status,
    optimal: v.optimal,
    previous: v.previous === undefined ? null : `${v.previous} ${v.unit}`,
    change: v.previous === undefined ? null : v.value < v.previous ? "down" : v.value > v.previous ? "up" : "same",
  }));
  try {
    const { data } = await completeStructured({
      name: "lab_summary",
      agent: "reader",
      schema: SummarySchema,
      apiKey: process.env.LAB_READER_API_KEY || undefined,
      maxTokens: 400,
      messages: [
        { role: "system", content: SUMMARY_SYSTEM },
        { role: "user", content: JSON.stringify(facts, null, 1) },
      ],
    });
    const summary = data.summary.trim();
    if (!summary || summary.length > 600 || !summaryNumbersOk(summary, values)) return null;
    const { data: check } = await completeStructured({
      name: "lab_summary_validation2",
      agent: "verifier",
      schema: SummaryCheckSchema,
      apiKey: process.env.LAB_VALIDATOR_API_KEY || undefined,
      maxTokens: 300,
      messages: [
        { role: "system", content: SUMMARY_CHECK_SYSTEM },
        { role: "user", content: `Values:\n${JSON.stringify(facts, null, 1)}\n\nSummary:\n"""\n${summary}\n"""` },
      ],
    });
    return check.ok && check.problems.length === 0 ? summary : null;
  } catch {
    // The summary is an extra: the checked values still come back without it.
    return null;
  }
}

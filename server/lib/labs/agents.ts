import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { ApiError } from "../http.ts";
import { completeStructured } from "../llm/structured.ts";
import { LAB_IDS, MARKERS, ReaderSchema, ValidatorSchema, type ReaderOutput } from "./markers.ts";

/**
 * Blood-test PDF → values, with two agents that use their own keys:
 *  - the reader (LAB_READER_API_KEY) finds the five values in the report text;
 *  - validation2 (LAB_VALIDATOR_API_KEY) reads the same text again and confirms or rejects each one.
 * markers.ts then checks every number against the text itself; a value is used only if both pass.
 * Without their own keys the agents fall back to the server's shared key.
 */

/** Characters of report text sent to a model; lab reports are a page or two. */
const MAX_TEXT = 14_000;
const MAX_PAGES = 6;

export async function pdfText(bytes: Uint8Array): Promise<string> {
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
  if (text.length < 40) throw new ApiError(422, "NO_TEXT", "This PDF has no text in it (it may be a scan). Upload the PDF the lab sent, not a photo of it.");
  return text.slice(0, MAX_TEXT);
}

const names = LAB_IDS.map((id) => `- ${id}: ${MARKERS[id].label} (${MARKERS[id].aliases.slice(0, 3).join(", ")})`).join("\n");

const READER_SYSTEM = `You read blood-test reports (Turkish or English) and copy out these values only:
${names}

Rules:
- Copy each number exactly as printed (keep a comma decimal as a comma) with its unit as printed, and copy the whole report line it is on.
- Only the patient's result: never the reference range, the previous result or a limit.
- If a value is not in the report, leave it out. Never guess or calculate one.
- date: the sample/collection date as yyyy-mm-dd, or "" if not printed.
- fasting: "yes" if the report says fasting/açlık, "no" if it says not fasting/tok, otherwise "unknown".
Answer with a JSON object only.`;

const VALIDATOR_SYSTEM = `You are validation2: you check another agent's reading of a blood-test report. You get the report text and the values it read. For each value, look at the report yourself and decide:
- "confirmed": the report prints exactly this number with this unit as the patient's result for this test.
- "wrong": the report has this test but the number or unit is different, or it was taken from the reference range, a previous result or another test.
- "not_in_report": the report does not have this test.
Be strict: when unsure, it is not confirmed. Give one short reason each. Answer with a JSON object only.`;

export async function readReport(text: string): Promise<{ reader: ReaderOutput; model: string }> {
  const { data, model } = await completeStructured({
    name: "lab_reader",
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
  const found = reader.values.map((v) => ({ id: v.id, printed: v.printed, unit: v.unit, line: v.line }));
  return completeStructured({
    name: "lab_validation2",
    schema: ValidatorSchema,
    apiKey: process.env.LAB_VALIDATOR_API_KEY || undefined,
    maxTokens: 700,
    messages: [
      { role: "system", content: VALIDATOR_SYSTEM },
      { role: "user", content: `Report text:\n"""\n${text}\n"""\n\nValues the reader found:\n${JSON.stringify(found, null, 1)}` },
    ],
  });
}

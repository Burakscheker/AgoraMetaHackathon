import { z } from "zod";
import { ApiError, LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { pdfText, readReport, validateReading } from "@/lib/labs/agents";
import { checkDate, combine } from "@/lib/labs/markers";

const Body = z.object({
  /** Base64 PDF, optionally as a data URI. */
  pdf: z.string().min(100).max(7_000_000),
});

/**
 * Blood-test PDF → the five scored values. The reader agent finds them, the validation2 agent checks
 * them, and every number is matched against the report text; only values that pass all three come
 * back. The PDF and its text are not stored.
 */
export const POST = route(
  async ({ req }) => {
    const { pdf } = await parseBody(req, Body, 7_200_000);
    const base64 = pdf.replace(/^data:application\/pdf;base64,/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new ApiError(400, "BAD_PDF", "The file is not in base64 format.");
    const bytes = Buffer.from(base64, "base64");
    if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ApiError(400, "BAD_PDF", "Only PDF files are accepted.");

    const text = await pdfText(new Uint8Array(bytes));
    const { reader, model: readerModel } = await readReport(text);
    const { data: validator, model: validatorModel } = await validateReading(text, reader);
    const { values, rejected } = combine(text, reader, validator);

    return Response.json({
      date: checkDate(reader.date),
      fasting: reader.fasting,
      values,
      rejected,
      agents: { reader: readerModel, validator: validatorModel },
    });
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

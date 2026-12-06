import { z } from "zod";
import { MealModelSchema } from "@/lib/foods/meal";
import { parsePersonal, PersonalInput, personalHints } from "@/lib/foods/personal";
import { estimateFromPicks } from "@/lib/foods/service";
import { ApiError, LLM_LIMIT, methodNotAllowed, parseBody, preflight, route } from "@/lib/http";
import { MEAL_SYSTEM_PROMPT } from "@/lib/llm/prompts";
import { completeStructured } from "@/lib/llm/structured";
import { isJpeg, stripJpegMetadata } from "@/lib/media/jpeg";
import { redact } from "@/lib/privacy/redact";

const Body = z.object({
  /** Base64 JPEG, optionally as a data URI. The app resizes photos to under ~300 KB first. */
  image: z.string().min(100).max(600_000),
  mimeType: z.literal("image/jpeg"),
  /** The person's own foods and usual portions (lib/foods/personal.ts); used for this answer, not stored. */
  personal: PersonalInput,
});

/**
 * Meal photo → foods and portions. The model only recognizes; every value comes from the food table,
 * or for foods the table lacks, from a checked lookup (lib/foods/lookup.ts: the person's own foods, the
 * caches, then the calorie agent). Every line is then read by the rules (lib/foods/checks.ts).
 * Metadata (location, device, time) is stripped before the photo leaves the server, and the photo is
 * not stored.
 */
export const POST = route(
  async ({ req }) => {
    const body = await parseBody(req, Body, 720_000);
    const { image } = body;
    const personal = parsePersonal(body.personal);
    const hints = personalHints(personal);
    const base64 = image.replace(/^data:image\/jpeg;base64,/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new ApiError(400, "BAD_IMAGE", "The photo is not in base64 format.");
    const bytes = Buffer.from(base64, "base64");
    if (!isJpeg(bytes)) throw new ApiError(400, "BAD_IMAGE", "Only JPEG photos are accepted.");

    let clean: Uint8Array;
    try {
      clean = stripJpegMetadata(bytes);
    } catch {
      throw new ApiError(400, "BAD_IMAGE", "Could not read the photo.");
    }

    const { data, model } = await completeStructured({
      name: "meal_estimate",
      agent: "vision",
      schema: MealModelSchema,
      kind: "vision",
      maxTokens: 700,
      messages: [
        { role: "system", content: MEAL_SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: `Pick the foods and drinks in the photo from the list and estimate their portions.${hints ? `\n\n${redact(hints)}` : ""}` },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(clean).toString("base64")}` } },
          ],
        },
      ],
    });
    return Response.json(await estimateFromPicks(data, model, "photo", personal));
  },
  { limit: LLM_LIMIT },
);

export const OPTIONS = preflight;

const other = methodNotAllowed("POST");
export { other as GET, other as PUT, other as PATCH, other as DELETE };

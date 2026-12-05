import { errorResponse } from "@/lib/llm";
import { badRequest } from "@/lib/requests";
import { transcribe } from "@/lib/voice/stt";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

/** The child's recorded speech as text. Body: multipart form with an `audio` file. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) return badRequest();

  try {
    return Response.json({ text: await transcribe(audio) });
  } catch (err) {
    return errorResponse(err);
  }
}

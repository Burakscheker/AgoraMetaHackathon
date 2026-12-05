import { errorResponse } from "@/lib/llm";
import { badRequest, SpeakRequest } from "@/lib/requests";
import { synthesize } from "@/lib/voice/tts";

/** One of the bunny's lines as MP3, from the configured voice provider. */
export async function POST(req: Request) {
  const parsed = SpeakRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest();

  try {
    const { audio, contentType } = await synthesize(parsed.data.text);
    return new Response(audio, { headers: { "Content-Type": contentType } });
  } catch (err) {
    return errorResponse(err);
  }
}

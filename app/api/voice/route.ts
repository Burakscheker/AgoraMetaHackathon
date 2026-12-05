import { connection } from "next/server";
import type { VoiceCapabilities } from "@/lib/types";
import { sttLabel } from "@/lib/voice/stt";
import { resolveTts } from "@/lib/voice/tts";

/** Which voice features are configured, so the child screen only offers what works. */
export async function GET() {
  // With Cache Components a GET handler is prerendered at build time; wait for a request so .env.local is read live.
  await connection();
  const { provider } = resolveTts();
  return Response.json({
    stt: sttLabel(),
    tts: provider.missing() ? null : provider.label(),
  } satisfies VoiceCapabilities);
}

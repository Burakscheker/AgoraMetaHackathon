import "server-only";
import { LLMError } from "../llm";
import { cleanTranscript } from "./text";

/** Speech-to-text: Groq's hosted Whisper, free tier. */
const GROQ_STT_URL = "https://api.groq.com/openai/v1/audio/transcriptions";

/** GROQ_API_KEY, or the LLM key when that one is already a Groq key. */
function groqKey(): string | undefined {
  return (
    process.env.GROQ_API_KEY ||
    [process.env.LLM_API_KEY, process.env.OPENROUTER_API_KEY].find((k) => k?.startsWith("gsk_"))
  );
}

const sttModel = () => process.env.STT_MODEL || "whisper-large-v3-turbo";

/** Shown to the UI; null when speech input is not configured. */
export function sttLabel(): string | null {
  return groqKey() ? `Groq Whisper (${sttModel()})` : null;
}

// Groq picks the decoder from the file name, so the extension has to match the recording.
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/flac": "flac",
};

function audioFilename(mimeType: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  return `speech.${EXTENSIONS[base] ?? "webm"}`;
}

interface WhisperSegment {
  text: string;
  no_speech_prob?: number;
  avg_logprob?: number;
}

/** The child's recorded speech as Turkish text; "" when nothing real was said. */
export async function transcribe(audio: Blob): Promise<string> {
  const key = groqKey();
  if (!key) {
    throw new LLMError("Ses tanıma için Groq anahtarı gerekli (.env.local içinde GROQ_API_KEY).", "NO_API_KEY", 501);
  }

  const form = new FormData();
  form.append("file", audio, audioFilename(audio.type));
  form.append("model", sttModel());
  form.append("language", "tr");
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");

  let res: Response;
  try {
    res = await fetch(GROQ_STT_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new LLMError("Ses tanıma zamanında yanıt vermedi.", "TIMEOUT", 504);
    }
    throw new LLMError("Groq sunucusuna bağlanılamadı.", "UPSTREAM", 502);
  }

  const body = (await res.json().catch(() => null)) as {
    text?: string;
    segments?: WhisperSegment[];
    error?: { message?: string };
  } | null;
  if (!res.ok) {
    if (res.status === 401) throw new LLMError("Groq anahtarı reddedildi (ses tanıma).", "NO_API_KEY", 500);
    const detail = body?.error?.message ?? res.statusText;
    throw new LLMError(`Groq ses tanıma hatası (${res.status}): ${detail}`, "UPSTREAM", 502);
  }

  // Whisper's own silence test: drop a segment it both thinks is silence and is unsure about.
  const spoken = body?.segments
    ? body.segments
        .filter((s) => !((s.no_speech_prob ?? 0) > 0.6 && (s.avg_logprob ?? 0) < -1))
        .map((s) => s.text)
        .join(" ")
    : (body?.text ?? "");
  return cleanTranscript(spoken);
}

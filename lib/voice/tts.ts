import "server-only";
import { spawn } from "node:child_process";
import path from "node:path";
import { LLMError } from "../llm";
import { speakable } from "./text";

/**
 * Text-to-speech providers for the bunny's voice. edge-tts is free and is the default;
 * ElevenLabs is the planned production voice. TTS_PROVIDER picks one explicitly,
 * otherwise adding ELEVENLABS_API_KEY is enough to switch.
 */
export type TtsProviderName = "edge" | "elevenlabs";

export interface TtsAudio {
  audio: Uint8Array<ArrayBuffer>;
  contentType: string;
}

interface TtsProvider {
  label: () => string;
  /** Name of the missing environment variable, or null when the provider can run. */
  missing: () => string | null;
  /** Everything that changes how a line sounds; part of the cache key. */
  voiceKey: () => string;
  synthesize: (text: string) => Promise<TtsAudio>;
}

const edgeConfig = () => ({
  python: process.env.PYTHON_BIN || "python3",
  voice: process.env.EDGE_TTS_VOICE || "tr-TR-EmelNeural",
  // Higher and a little faster than Emel's normal voice, so she sounds like a small plush bunny.
  pitch: process.env.EDGE_TTS_PITCH || "+30Hz",
  rate: process.env.EDGE_TTS_RATE || "+8%",
});

const elevenConfig = () => ({
  key: process.env.ELEVENLABS_API_KEY ?? "",
  voiceId: process.env.ELEVENLABS_VOICE_ID ?? "",
  model: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
});

const PROVIDERS: Record<TtsProviderName, TtsProvider> = {
  edge: {
    label: () => `edge-tts (${edgeConfig().voice})`,
    missing: () => null,
    voiceKey: () => {
      const c = edgeConfig();
      return `${c.voice}|${c.pitch}|${c.rate}`;
    },
    synthesize: synthesizeEdge,
  },
  elevenlabs: {
    label: () => `ElevenLabs (${elevenConfig().model})`,
    missing: () => {
      const c = elevenConfig();
      if (!c.key) return "ELEVENLABS_API_KEY";
      return c.voiceId ? null : "ELEVENLABS_VOICE_ID";
    },
    voiceKey: () => {
      const c = elevenConfig();
      return `${c.voiceId}|${c.model}`;
    },
    synthesize: synthesizeElevenLabs,
  },
};

/** Read on every call so edits to .env.local apply without a restart. */
export function resolveTts() {
  const configured = process.env.TTS_PROVIDER;
  const name: TtsProviderName =
    configured && Object.hasOwn(PROVIDERS, configured)
      ? (configured as TtsProviderName)
      : process.env.ELEVENLABS_API_KEY
        ? "elevenlabs"
        : "edge";
  return { name, provider: PROVIDERS[name] };
}

// The opening line and short replies repeat, and ElevenLabs bills every character.
const cache = new Map<string, TtsAudio>();
const CACHE_SIZE = 100;

/** One line of speech as audio from the configured provider. */
export async function synthesize(rawText: string): Promise<TtsAudio> {
  const text = speakable(rawText);
  if (!text) throw new LLMError("Seslendirilecek metin yok.", "BAD_REQUEST", 400);
  const { name, provider } = resolveTts();
  const missing = provider.missing();
  if (missing) {
    throw new LLMError(`${provider.label()} için ${missing} tanımlı değil (.env.local).`, "NO_API_KEY", 500);
  }

  const key = `${name}|${provider.voiceKey()}|${text}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const audio = await provider.synthesize(text);
  cache.set(key, audio);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return audio;
}

// edge-tts is a Python package; the helper streams its MP3 to stdout.
const EDGE_SCRIPT = path.join(process.cwd(), "scripts", "edge_tts_stdout.py");

function synthesizeEdge(text: string): Promise<TtsAudio> {
  const { python, voice, pitch, rate } = edgeConfig();
  return new Promise((resolve, reject) => {
    // turbopackIgnore: the command is only known at run time, and tracing it would bundle the whole project.
    const child = spawn(/*turbopackIgnore: true*/ python, [EDGE_SCRIPT], {
      windowsHide: true,
      // Python 3.13+ colours tracebacks; the escape codes would end up in the error message.
      env: { ...process.env, PYTHON_COLORS: "0" },
    });
    const chunks: Buffer[] = [];
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new LLMError("Ses zamanında üretilemedi.", "TIMEOUT", 504));
    }, 20_000);

    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    // Without this, a missing Python makes the stdin write throw EPIPE and take the server down.
    child.stdin.on("error", () => {});
    child.on("error", () => {
      clearTimeout(timer);
      reject(new LLMError(`Python çalıştırılamadı (${python}). PYTHON_BIN ayarını kontrol edin.`, "UPSTREAM", 500));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const audio = Buffer.concat(chunks);
      if (code === 0 && audio.length > 0) {
        resolve({ audio: new Uint8Array(audio), contentType: "audio/mpeg" });
        return;
      }
      const reason = stderr.trim().split("\n").at(-1) || `çıkış kodu ${code}`;
      reject(new LLMError(`edge-tts başarısız: ${reason}`, "UPSTREAM", 502));
    });

    child.stdin.end(JSON.stringify({ text, voice, pitch, rate }));
  });
}

async function synthesizeElevenLabs(text: string): Promise<TtsAudio> {
  const { key, voiceId, model } = elevenConfig();
  let res: Response;
  try {
    res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({
          text,
          model_id: model,
          // The API docs say multilingual_v2 does not take language_code; newer models use it for Turkish normalisation.
          ...(model.includes("multilingual_v2") ? {} : { language_code: "tr" }),
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new LLMError("ElevenLabs zamanında yanıt vermedi.", "TIMEOUT", 504);
    }
    throw new LLMError("ElevenLabs sunucusuna bağlanılamadı.", "UPSTREAM", 502);
  }

  if (!res.ok) {
    if (res.status === 401) throw new LLMError("ElevenLabs anahtarı reddedildi.", "NO_API_KEY", 500);
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new LLMError(`ElevenLabs hatası (${res.status}): ${detail}`, "UPSTREAM", 502);
  }
  return { audio: new Uint8Array(await res.arrayBuffer()), contentType: "audio/mpeg" };
}

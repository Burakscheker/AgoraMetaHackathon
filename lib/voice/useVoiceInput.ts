"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceInputState = "idle" | "recording" | "transcribing";
export type VoiceProblem = "not-heard" | "no-mic" | "error";

interface VoiceInputOptions {
  onText: (text: string) => void;
  onProblem: (problem: VoiceProblem) => void;
}

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
/** Room noise is measured this long after the tap; speech has to be clearly louder. */
const CALIBRATION_MS = 300;
const MIN_SPEECH_LEVEL = 0.03;
const MAX_SPEECH_LEVEL = 0.06;
const SILENCE_MS = 1300;
const NO_SPEECH_MS = 7000;
const MAX_RECORDING_MS = 20_000;
/** Whisper invents sentences for near-silent clips, so very short speech is never sent. */
const MIN_SPEECH_MS = 400;

/**
 * Tap to talk: records until the child goes quiet, then turns the speech into text
 * with /api/transcribe. A second tap ends the recording early.
 */
export function useVoiceInput(options: VoiceInputOptions) {
  const [state, setState] = useState<VoiceInputState>("idle");
  const [level, setLevel] = useState(0);
  const optionsRef = useRef(options);
  const finishRef = useRef<((send: boolean) => void) | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  });

  const start = useCallback(async () => {
    if (finishRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      optionsRef.current.onProblem("no-mic");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      optionsRef.current.onProblem("no-mic");
      return;
    }

    const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const startedAt = performance.now();
    let lastTick = startedAt;
    let noiseSum = 0;
    let noiseFrames = 0;
    let threshold = MIN_SPEECH_LEVEL;
    let heardSpeech = false;
    let speechMs = 0;
    let quietSince = 0;
    let shownLevel = 0;
    let send = true;
    let frame = 0;

    const finish = (sendAudio: boolean) => {
      send = sendAudio;
      cancelAnimationFrame(frame);
      if (recorder.state !== "inactive") recorder.stop();
    };

    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      const now = performance.now();
      const elapsed = now - startedAt;

      if (elapsed < CALIBRATION_MS) {
        noiseSum += rms;
        noiseFrames += 1;
        threshold = Math.min(MAX_SPEECH_LEVEL, Math.max(MIN_SPEECH_LEVEL, (noiseSum / noiseFrames) * 2.5));
      } else if (rms > threshold) {
        heardSpeech = true;
        speechMs += now - lastTick;
        quietSince = 0;
      } else if (heardSpeech && !quietSince) {
        quietSince = now;
      }
      lastTick = now;

      // Re-render only on visible changes, not 60 times a second.
      const nextLevel = Math.min(1, rms * 6);
      if (Math.abs(nextLevel - shownLevel) > 0.05) {
        shownLevel = nextLevel;
        setLevel(nextLevel);
      }

      const wentQuiet = quietSince > 0 && now - quietSince > SILENCE_MS;
      if (wentQuiet || (!heardSpeech && elapsed > NO_SPEECH_MS) || elapsed > MAX_RECORDING_MS) {
        finish(true);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      void audioContext.close();
      finishRef.current = null;
      setLevel(0);
      if (!send) {
        setState("idle");
        return;
      }
      if (speechMs < MIN_SPEECH_MS) {
        setState("idle");
        optionsRef.current.onProblem("not-heard");
        return;
      }
      setState("transcribing");
      const audio = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
      transcribe(audio)
        .then((text) => (text ? optionsRef.current.onText(text) : optionsRef.current.onProblem("not-heard")))
        .catch(() => optionsRef.current.onProblem("error"))
        .finally(() => setState("idle"));
    };

    finishRef.current = finish;
    recorder.start();
    setState("recording");
    frame = requestAnimationFrame(tick);
  }, []);

  const stop = useCallback(() => finishRef.current?.(true), []);

  // Leaving the screen mid-recording releases the microphone without sending anything.
  useEffect(() => {
    const session = finishRef;
    return () => session.current?.(false);
  }, []);

  return { state, level, start, stop };
}

async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  form.append("audio", audio);
  const res = await fetch("/api/transcribe", { method: "POST", body: form });
  const data = (await res.json().catch(() => null)) as { text?: string } | null;
  if (!res.ok) throw new Error(`transcribe failed (${res.status})`);
  return data?.text?.trim() ?? "";
}

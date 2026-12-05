"use client";

import { useEffect, useState } from "react";
import type { VoiceCapabilities } from "../types";

/** What the server can do: whether speech input works and which voice speaks. */
export function useVoiceCapabilities(): VoiceCapabilities | null {
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/voice")
      .then((res) => (res.ok ? (res.json() as Promise<VoiceCapabilities>) : null))
      .then((c) => {
        if (alive) setCapabilities(c);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return capabilities;
}

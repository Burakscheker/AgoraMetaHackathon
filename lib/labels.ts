import type { Emotion, OverallLevel } from "./schema";

export const EMOTION_LABEL: Record<Emotion, { tr: string; emoji: string }> = {
  happy: { tr: "Mutlu", emoji: "😊" },
  excited: { tr: "Heyecanlı", emoji: "🤩" },
  calm: { tr: "Sakin", emoji: "😌" },
  curious: { tr: "Meraklı", emoji: "🤔" },
  neutral: { tr: "Nötr", emoji: "😐" },
  tired: { tr: "Yorgun", emoji: "😴" },
  sad: { tr: "Üzgün", emoji: "😢" },
  lonely: { tr: "Yalnız", emoji: "🥺" },
  anxious: { tr: "Endişeli", emoji: "😟" },
  scared: { tr: "Korkmuş", emoji: "😨" },
  angry: { tr: "Kızgın", emoji: "😠" },
  ashamed: { tr: "Utanmış", emoji: "😳" },
};

export function emotionLabel(e: string | undefined) {
  return (e && EMOTION_LABEL[e as Emotion]) || { tr: "—", emoji: "·" };
}

/** Status palette (dataviz reference): always paired with an icon and a label. */
export const LEVEL_META: Record<OverallLevel, { tr: string; icon: string; color: string; bg: string; text: string }> = {
  none: { tr: "Sinyal yok", icon: "✓", color: "#0aac23", bg: "bg-emerald-50", text: "text-emerald-800" },
  watch: { tr: "İzle", icon: "◔", color: "#fbb315", bg: "bg-amber-50", text: "text-amber-900" },
  attention: { tr: "Dikkat", icon: "!", color: "#f18a59", bg: "bg-orange-50", text: "text-orange-900" },
  urgent: { tr: "Acil", icon: "‼", color: "#dc3c3d", bg: "bg-red-50", text: "text-red-900" },
};

export type BunnyFace = "happy" | "caring" | "curious";

export function faceForEmotion(e: string | undefined): BunnyFace {
  switch (e) {
    case "happy":
    case "excited":
    case "calm":
      return "happy";
    case "sad":
    case "lonely":
    case "anxious":
    case "scared":
    case "angry":
    case "ashamed":
    case "tired":
      return "caring";
    default:
      return "curious";
  }
}

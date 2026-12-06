import "server-only";
import { z } from "zod";
import { completeStructured } from "../llm/structured.ts";
import { alertNumbersOk, type Alert } from "./decide.ts";

const SYSTEM = `You write one push-notification line for a wellness app. You get a topic and a few numbers.
Rules: one sentence, under 110 characters, friendly and calm, a small concrete next step. Use only the numbers given, or none. No medical claims, no guilt, no emoji. Answer with a JSON object only.`;

const TextSchema = z.object({ text: z.string() });

/** The alert agent's second half: Muse Ember words each alert. The engine's own text stays on any failure. */
export async function writeAlerts(alerts: Alert[]): Promise<Alert[]> {
  if (process.env.ALERT_AGENT === "off") return alerts;
  return Promise.all(
    alerts.map(async (alert) => {
      try {
        const { data } = await completeStructured({
          name: "alert_text",
          agent: "alert",
          schema: TextSchema,
          maxTokens: 120,
          timeoutMs: 8000,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: JSON.stringify({ topic: alert.topic, numbers: alert.facts }) },
          ],
        });
        const text = data.text.replace(/\s+/g, " ").trim();
        return text.length >= 10 && text.length <= 140 && alertNumbersOk(text, alert) ? { ...alert, text } : alert;
      } catch {
        return alert;
      }
    }),
  );
}

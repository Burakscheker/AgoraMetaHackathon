import { z } from "zod";
import { MAX_AGE, MIN_AGE } from "./types";

/** Request bodies the API routes accept. */
const Profile = z.object({
  name: z.string().max(40),
  age: z.number().int().min(MIN_AGE).max(MAX_AGE),
});

const Messages = z
  .array(
    z.object({
      role: z.enum(["child", "bunny"]),
      text: z.string().min(1).max(1000),
    }),
  )
  .min(1)
  .max(60);

export const ChatRequest = z.object({
  profile: Profile,
  messages: Messages,
  hint: z.object({ mood: z.string().max(20), level: z.string().max(20) }).optional(),
});

export const AnalyzeRequest = z.object({
  profile: Profile,
  messages: Messages,
});

export const SpeakRequest = z.object({
  text: z.string().min(1).max(1000),
});

export function badRequest() {
  return Response.json({ error: "Geçersiz istek.", code: "BAD_REQUEST" }, { status: 400 });
}

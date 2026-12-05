import { preflight, withCors } from "@/lib/http";

/** Unauthenticated liveness check. Says nothing about weights, keys or users. */
export function GET(req: Request) {
  return withCors(req, Response.json({ ok: true, service: "saglik-skoru" }));
}

export const OPTIONS = preflight;

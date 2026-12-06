import type { ZodType } from "zod";
import { requireUser, type AuthUser } from "./auth.ts";
import { ApiError, type ErrorBody } from "./errors.ts";
import { LLMError } from "./llm/client.ts";
import { allow } from "./rate-limit.ts";

export { ApiError };

/** Model routes: 20 calls a minute per user, shared between them. */
export const LLM_LIMIT = { bucket: "llm", perMinute: 20 };

function allowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * CORS for the web build of the app (Expo web). The native app is not subject to CORS.
 * Only origins listed in ALLOWED_ORIGINS get the headers.
 */
export function withCors(req: Request, res: Response): Response {
  res.headers.append("Vary", "Origin");
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins().includes(origin)) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.headers.set("Access-Control-Max-Age", "600");
  }
  return res;
}

export function preflight(req: Request): Response {
  return withCors(req, new Response(null, { status: 204 }));
}

function json(body: ErrorBody, status: number): Response {
  return Response.json(body, { status });
}

/**
 * Next answers a method a route file does not export with an empty 405. Routes export this for the
 * other methods instead, so every client gets the usual JSON error body and an Allow header.
 */
export function methodNotAllowed(...allowed: ("GET" | "POST")[]) {
  return (req: Request): Response => {
    const res = json({ error: `This endpoint only accepts ${allowed.join(" and ")}.`, code: "METHOD_NOT_ALLOWED" }, 405);
    res.headers.set("Allow", [...allowed, "OPTIONS"].join(", "));
    return withCors(req, res);
  };
}

/** Unknown paths under /api (app/api/[...path]): a JSON 404 instead of Next's HTML page. */
export function notFound(req: Request): Response {
  return withCors(req, json({ error: "There is no such endpoint.", code: "NOT_FOUND" }, 404));
}

/** Turns any thrown error into a JSON response. Details stay in the server log, not in the response. */
export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return json({ error: err.message, code: err.code, ...(err.issues ? { issues: err.issues } : {}) }, err.status);
  }
  if (err instanceof LLMError) {
    console.error(`[llm] ${err.code}: ${err.message}`);
    switch (err.code) {
      case "NO_API_KEY":
        return json({ error: "The server has no model key, or the key is invalid.", code: err.code }, 503);
      case "TIMEOUT":
        return json({ error: "The model did not answer in time. Try again.", code: err.code }, 504);
      case "BAD_OUTPUT":
        return json({ error: "The model did not return a valid answer. Try again.", code: err.code }, 502);
      default:
        if (err.status === 429) {
          // The provider's own quota (tokens or requests a minute), not ours.
          const res = json({ error: "The model is busy right now. Try again in a minute.", code: "MODEL_BUSY" }, 429);
          res.headers.set("Retry-After", "60");
          return res;
        }
        return json({ error: "The model service can't be reached right now. Try again in a bit.", code: err.code }, 502);
    }
  }
  console.error("[api] unexpected error:", err);
  return json({ error: "Something unexpected went wrong.", code: "INTERNAL" }, 500);
}

const tooLarge = () => new ApiError(413, "TOO_LARGE", "The request is too large.");

/** Reads the body without holding more than `maxBytes` in memory. */
async function readText(req: Request, maxBytes: number): Promise<string> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Parses and validates a JSON body; 400 with the rejected field names when it does not match. */
export async function parseBody<T>(req: Request, schema: ZodType<T>, maxBytes = 100_000): Promise<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readText(req, maxBytes));
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, "BAD_JSON", "The request body is not valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "(body)"}: ${i.code}`);
    throw new ApiError(400, "BAD_REQUEST", "Some fields in the request are invalid.", issues);
  }
  return parsed.data;
}

export interface RouteOptions {
  /** Requests a minute per user; routes with the same bucket share the count. */
  limit?: { bucket: string; perMinute: number };
}

/**
 * Wraps a route handler: requires a signed-in user, applies the rate limit, turns errors into
 * JSON and adds CORS headers.
 */
export function route(handler: (ctx: { req: Request; user: AuthUser }) => Promise<Response>, opts: RouteOptions = {}) {
  return async (req: Request): Promise<Response> => {
    try {
      const user = await requireUser(req);
      if (opts.limit && !allow(`${opts.limit.bucket}:${user.uid}`, opts.limit.perMinute, 60_000)) {
        throw new ApiError(429, "RATE_LIMITED", "Too many requests. Try again in a bit.");
      }
      return withCors(req, await handler({ req, user }));
    } catch (err) {
      return withCors(req, errorResponse(err));
    }
  };
}

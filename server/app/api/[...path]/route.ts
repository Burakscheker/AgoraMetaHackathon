import { notFound, preflight } from "@/lib/http";

/** Any /api path without its own route: a JSON 404 (with CORS headers) instead of Next's HTML page. */
export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
export const OPTIONS = preflight;

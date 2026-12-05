import "server-only";
import { getAuth } from "firebase-admin/auth";
import { ApiError } from "./errors.ts";
import { adminApp } from "./firebase-admin.ts";

export interface AuthUser {
  uid: string;
}

/**
 * The signed-in Firebase user behind a request, from `Authorization: Bearer <ID token>`.
 * Outside production, `Bearer dev` is accepted as AUTH_DEV_UID so the server can be tried without the app.
 */
export async function requireUser(req: Request): Promise<AuthUser> {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization")?.trim() ?? "");
  if (!match) throw new ApiError(401, "UNAUTHENTICATED", "Giriş gerekli: istekte Firebase oturum anahtarı yok.");
  const token = match[1];

  const devUid = process.env.AUTH_DEV_UID?.trim();
  if (token === "dev" && devUid && process.env.NODE_ENV !== "production") return { uid: devUid };

  const auth = getAuth(adminApp());
  try {
    const decoded = await auth.verifyIdToken(token);
    return { uid: decoded.uid };
  } catch (err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" && code.startsWith("auth/")) {
      throw new ApiError(401, "UNAUTHENTICATED", "Oturum geçersiz ya da süresi dolmuş. Yeniden giriş yap.");
    }
    // Not the token's fault, e.g. Google's public keys could not be fetched.
    console.error("[auth] token check failed:", err instanceof Error ? err.message : err);
    throw new ApiError(503, "AUTH_UNAVAILABLE", "Oturum şu an doğrulanamadı. Biraz sonra tekrar dene.");
  }
}

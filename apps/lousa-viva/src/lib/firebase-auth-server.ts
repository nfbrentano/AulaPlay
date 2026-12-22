import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";
import { FIREBASE_SESSION_COOKIE_NAME } from "./firebase-auth-shared";

const FIREBASE_JWKS_URL = new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
);

let remoteJwks: JWTVerifyGetKey | null = null;

function getFirebaseRemoteJwks(): JWTVerifyGetKey {
  if (!remoteJwks) {
    remoteJwks = createRemoteJWKSet(FIREBASE_JWKS_URL);
  }
  return remoteJwks;
}

export interface VerifiedTeacherUser {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
  provider?: string;
}

export interface VerifyFirebaseTokenOptions {
  projectId?: string;
  jwks?: JWTVerifyGetKey;
  nowEpochSeconds?: number;
}

export function getConfiguredFirebaseProjectId(): string | undefined {
  const raw =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  return raw || undefined;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  options: VerifyFirebaseTokenOptions = {},
): Promise<VerifiedTeacherUser | null> {
  const projectId = options.projectId ?? getConfiguredFirebaseProjectId();
  if (!projectId || !idToken?.trim()) {
    return null;
  }

  try {
    const jwks = options.jwks ?? getFirebaseRemoteJwks();
    const { payload } = await jwtVerify(idToken.trim(), jwks, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      ...(options.nowEpochSeconds !== undefined
        ? { currentDate: new Date(options.nowEpochSeconds * 1000) }
        : {}),
    });

    const uid = typeof payload.sub === "string" ? payload.sub.trim() : "";
    if (!uid || uid.length > 128) {
      return null;
    }

    const nowSec =
      options.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
    if (
      typeof payload.auth_time === "number" &&
      payload.auth_time > nowSec + 60
    ) {
      return null;
    }

    const firebaseClaim = payload.firebase as
      | { sign_in_provider?: string }
      | undefined;

    return {
      uid,
      ...(typeof payload.email === "string" ? { email: payload.email } : {}),
      ...(typeof payload.name === "string" ? { name: payload.name } : {}),
      ...(typeof payload.picture === "string"
        ? { picture: payload.picture }
        : {}),
      ...(typeof firebaseClaim?.sign_in_provider === "string"
        ? { provider: firebaseClaim.sign_in_provider }
        : {}),
    };
  } catch {
    return null;
  }
}

export const verifyFirebaseToken = verifyFirebaseIdToken;

export function parseCookieValue(
  cookieHeader: string | null,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === cookieName) {
      const value = part.slice(eqIndex + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function extractTeacherTokenFromRequest(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token) return token;
  }
  return parseCookieValue(
    request.headers.get("cookie"),
    FIREBASE_SESSION_COOKIE_NAME,
  );
}

export function isTeacherAuthEnforced(explicitOverride?: boolean): boolean {
  if (typeof explicitOverride === "boolean") {
    return explicitOverride;
  }
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  return Boolean(getConfiguredFirebaseProjectId());
}

export interface TeacherAuthGuardDeps {
  authRequired?: boolean;
  verifyToken?: (token: string) => Promise<VerifiedTeacherUser | null>;
}

export async function requireTeacherAuth(
  request: Request,
  deps: TeacherAuthGuardDeps = {},
): Promise<
  | { ok: true; user: VerifiedTeacherUser | null }
  | { ok: false; response: Response }
> {
  if (!isTeacherAuthEnforced(deps.authRequired)) {
    return { ok: true, user: null };
  }

  const token = extractTeacherTokenFromRequest(request);
  if (!token) {
    return {
      ok: false,
      response: Response.json(
        {
          error: "UNAUTHORIZED",
          message: "Faça login como professor para continuar.",
        },
        { status: 401 },
      ),
    };
  }

  const verify = deps.verifyToken ?? verifyFirebaseIdToken;
  const user = await verify(token);
  if (!user) {
    return {
      ok: false,
      response: Response.json(
        {
          error: "UNAUTHORIZED",
          message: "Sessão expirada ou inválida. Faça login novamente.",
        },
        { status: 401 },
      ),
    };
  }

  return { ok: true, user };
}

export function buildSessionCookieHeader(
  idToken: string,
  isProd: boolean = process.env.NODE_ENV === "production",
): string {
  const parts = [
    `${FIREBASE_SESSION_COOKIE_NAME}=${encodeURIComponent(idToken)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=3600",
  ];
  if (isProd) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(
  isProd: boolean = process.env.NODE_ENV === "production",
): string {
  const parts = [
    `${FIREBASE_SESSION_COOKIE_NAME}=`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=0",
  ];
  if (isProd) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

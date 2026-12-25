import {
  DEFAULT_APP_LOCALE,
  getMessages,
  type AppLocale,
  type MessagesDictionary,
} from "./i18n";

export const FIREBASE_SESSION_COOKIE_NAME = "aulaplay_session";

const JWT_SEGMENT_PATTERN = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/;

export const COMPLETE_SIGNUP_PATH = "/concluir-cadastro";
export const EMAIL_FOR_SIGN_IN_STORAGE_KEY = "aulaplay:pending_invite_email";

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidBasicEmail(email: string): boolean {
  const cleaned = email.trim();
  return cleaned.length > 0 && cleaned.length <= 320 && BASIC_EMAIL_PATTERN.test(cleaned);
}

/**
 * Builds the canonical `/concluir-cadastro` redirect URL for Firebase Email Link.
 */
export function buildCompleteSignupUrl(origin?: string): string {
  const rawOrigin =
    origin?.trim() ||
    (typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "") ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "https://aulaplay-web.web.app";
  const cleanOrigin = rawOrigin.replace(/\/+$/, "");
  return `${cleanOrigin}${COMPLETE_SIGNUP_PATH}`;
}

export type CompleteSignupValidationErrorCode =
  | "invalid_email"
  | "invalid_name"
  | "weak_password"
  | "password_mismatch";

export function validateCompleteSignupInput(input: {
  email: string;
  displayName: string;
  password: string;
  confirmPassword: string;
}):
  | {
      ok: true;
      email: string;
      displayName: string;
      password: string;
    }
  | {
      ok: false;
      errorCode: CompleteSignupValidationErrorCode;
    } {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!isValidBasicEmail(cleanEmail)) {
    return { ok: false, errorCode: "invalid_email" };
  }
  const cleanName = input.displayName.trim();
  if (cleanName.length < 2 || cleanName.length > 120) {
    return { ok: false, errorCode: "invalid_name" };
  }
  if (input.password.length < 6) {
    return { ok: false, errorCode: "weak_password" };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, errorCode: "password_mismatch" };
  }
  return {
    ok: true,
    email: cleanEmail,
    displayName: cleanName,
    password: input.password,
  };
}

/**
 * Accepts only safe internal relative paths starting with a single `/`.
 * Prevents open redirects like `https://evil.com`, `//evil.com`, or `/\evil.com`.
 */
export function sanitizeNextPath(rawNext: string | null | undefined): string {
  if (!rawNext || typeof rawNext !== "string") {
    return "/";
  }
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/")) {
    return "/";
  }
  if (
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return "/";
  }
  if (
    trimmed === "/login" ||
    trimmed.startsWith("/login?") ||
    trimmed === COMPLETE_SIGNUP_PATH ||
    trimmed.startsWith(`${COMPLETE_SIGNUP_PATH}?`)
  ) {
    return "/";
  }
  return trimmed;
}

/**
 * Teacher pages require authentication when Firebase is configured.
 * Student pages (`/j`, `/j/[pin]`), `/login`, `/concluir-cadastro`, and health/static/API paths
 * stay accessible without HTML redirects (protected API routes enforce JSON 401 themselves).
 */
export function isProtectedTeacherPage(pathname: string): boolean {
  if (
    pathname === "/login" ||
    pathname === COMPLETE_SIGNUP_PATH ||
    pathname.startsWith(`${COMPLETE_SIGNUP_PATH}/`) ||
    pathname === "/j" ||
    pathname.startsWith("/j/") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/downloads/") ||
    pathname.startsWith("/demos/") ||
    pathname.startsWith("/dev/") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt"
  ) {
    return false;
  }

  return (
    pathname === "/" ||
    pathname === "/admin" ||
    pathname === "/dashboard" ||
    pathname === "/history" ||
    pathname === "/launch" ||
    pathname.startsWith("/lobby/") ||
    pathname.startsWith("/play/") ||
    pathname.startsWith("/results/")
  );
}

/**
 * Fast structural check for Edge middleware; cryptographic RS256 verification
 * always runs in Node.js server handlers via `verifyFirebaseIdToken`.
 */
export function hasPlausibleJwtStructure(
  token: string | null | undefined,
): boolean {
  if (!token || typeof token !== "string") {
    return false;
  }
  return token.length <= 8192 && JWT_SEGMENT_PATTERN.test(token.trim());
}

export interface FirebaseFunctionErrorInfo {
  code: string;
  reason: string | null;
  retryMinutes: number | null;
  message: string;
}

export function extractFirebaseFunctionErrorInfo(
  error: unknown,
): FirebaseFunctionErrorInfo {
  const obj =
    error && typeof error === "object"
      ? (error as {
          code?: unknown;
          message?: unknown;
          details?: unknown;
        })
      : null;
  const code = typeof obj?.code === "string" ? obj.code : "";
  const message =
    typeof obj?.message === "string"
      ? obj.message
      : error instanceof Error
        ? error.message
        : "";
  const details =
    obj?.details && typeof obj.details === "object"
      ? (obj.details as { reason?: unknown; retryMinutes?: unknown })
      : null;
  const reason = typeof details?.reason === "string" ? details.reason : null;
  const retryMinutes =
    typeof details?.retryMinutes === "number" &&
    Number.isFinite(details.retryMinutes)
      ? details.retryMinutes
      : null;

  return { code, reason, retryMinutes, message };
}

/**
 * Returns true only when Cloud Functions is unreachable / not deployed,
 * never when the function returned an authoritative domain error.
 */
export function isFunctionsUnavailableError(error: unknown): boolean {
  const info = extractFirebaseFunctionErrorInfo(error);
  if (info.reason) {
    return false;
  }
  if (
    info.code === "functions/not-found" ||
    info.code === "functions/unavailable" ||
    info.code === "functions/unimplemented"
  ) {
    return true;
  }
  if (info.code === "functions/internal") {
    return true;
  }
  if (
    error instanceof TypeError &&
    /fetch|network|cors/i.test(error.message || "")
  ) {
    return true;
  }
  return false;
}

const AUTH_ERROR_KEYS: Record<string, keyof MessagesDictionary["authErrors"]> = {
  "auth/invalid-credential": "wrongCredentials",
  "auth/wrong-password": "wrongCredentials",
  "auth/user-not-found": "wrongCredentials",
  "auth/invalid-email": "invalidEmail",
  "auth/email-already-in-use": "emailInUse",
  "auth/weak-password": "weakPassword",
  "auth/too-many-requests": "tooManyRequests",
  "auth/popup-closed-by-user": "popupClosed",
  "auth/popup-blocked": "popupBlocked",
  "auth/cancelled-popup-request": "popupAlreadyOpen",
  "auth/unauthorized-domain": "notConfigured",
  "auth/operation-not-allowed": "notConfigured",
  "auth/expired-action-code": "linkExpired",
  "auth/invalid-action-code": "linkInvalid",
  "auth/user-mismatch": "linkOtherEmail",
  "auth/requires-recent-login": "confirmationExpired",
  "auth/network-request-failed": "network",
  "auth/user-disabled": "userDisabled",
};

/** Sign-in failure as text for the user; the code goes to the console. */
export function translateFirebaseAuthError(
  error: unknown,
  locale: AppLocale = DEFAULT_APP_LOCALE,
): string {
  const code =
    typeof error === "string"
      ? error
      : ((error as { code?: unknown } | null)?.code ?? "");
  const key = AUTH_ERROR_KEYS[String(code)] ?? "generic";
  if (key === "generic" || key === "notConfigured") console.error(error);
  return getMessages(locale).authErrors[key];
}

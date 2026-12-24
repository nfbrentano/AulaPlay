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

export function translateFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === "string"
      ? error
      : error &&
          typeof error === "object" &&
          "code" in error &&
          typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos. Confira seus dados e tente novamente.";
    case "auth/invalid-email":
      return "Informe um endereço de e-mail válido.";
    case "auth/email-already-in-use":
      return "Já existe uma conta cadastrada com este e-mail. Tente entrar ou recuperar sua senha.";
    case "auth/weak-password":
      return "A senha precisa ter pelo menos 6 caracteres.";
    case "auth/too-many-requests":
      return "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.";
    case "auth/popup-closed-by-user":
      return "A janela de login do Google foi fechada antes de concluir. Tente novamente.";
    case "auth/popup-blocked":
      return "O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.";
    case "auth/cancelled-popup-request":
      return "Outra janela de login já está aberta. Conclua o acesso ou tente novamente.";
    case "auth/unauthorized-domain":
      return "Este domínio ainda não está autorizado no Firebase Authentication. Adicione o domínio nas configurações do projeto.";
    case "auth/expired-action-code":
      return "Este link de acesso expirou. Peça ao administrador para reenviar o convite ou use 'Esqueci minha senha' na tela de login.";
    case "auth/invalid-action-code":
      return "Este link de acesso é inválido ou já foi utilizado. Peça ao administrador para reenviar o convite.";
    case "auth/user-mismatch":
      return "O e-mail informado não corresponde ao link de convite recebido.";
    case "auth/requires-recent-login":
      return "A confirmação expirou. Abra novamente o link mais recente enviado ao seu e-mail.";
    case "auth/operation-not-allowed":
      return "Este método de login ainda não está ativado no projeto Firebase (ative E-mail/Senha e Link por E-mail no Firebase Console).";
    case "auth/network-request-failed":
      return "Falha de conexão com o Firebase. Verifique sua internet e tente novamente.";
    case "auth/user-disabled":
      return "Esta conta foi desativada. Entre em contato com o suporte.";
    default:
      return "Não foi possível concluir a autenticação. Tente novamente em instantes.";
  }
}

export const FIREBASE_SESSION_COOKIE_NAME = "aulaplay_session";

const JWT_SEGMENT_PATTERN = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/;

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
  if (trimmed === "/login" || trimmed.startsWith("/login?")) {
    return "/";
  }
  return trimmed;
}

/**
 * Teacher pages require authentication when Firebase is configured.
 * Student pages (`/j`, `/j/[pin]`) and health/static/API paths stay accessible
 * without HTML redirects (protected API routes enforce JSON 401 themselves).
 */
export function isProtectedTeacherPage(pathname: string): boolean {
  if (
    pathname === "/login" ||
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
    case "auth/operation-not-allowed":
      return "Este método de login ainda não está ativado no projeto Firebase (ative Google e E-mail/Senha no Firebase Console).";
    case "auth/network-request-failed":
      return "Falha de conexão com o Firebase. Verifique sua internet e tente novamente.";
    case "auth/user-disabled":
      return "Esta conta foi desativada. Entre em contato com o suporte.";
    default:
      return "Não foi possível concluir a autenticação. Tente novamente em instantes.";
  }
}

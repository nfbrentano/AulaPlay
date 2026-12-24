import { NextRequest, NextResponse } from "next/server";
import {
  FIREBASE_SESSION_COOKIE_NAME,
  hasPlausibleJwtStructure,
  isProtectedTeacherPage,
  sanitizeNextPath,
} from "./lib/firebase-auth-shared";
import {
  buildSecurityHeaders,
  MEDIA_PROXY_SECURITY_HEADERS,
} from "./lib/security-headers";

const IS_STATIC_EXPORT = process.env.NEXT_STATIC_EXPORT === "true";

function generateBase64Nonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

export function applySecurityHeaders(
  pathname: string,
  response: NextResponse,
  isProd = process.env.NODE_ENV === "production",
): NextResponse {
  if (pathname.startsWith("/api/media-proxy")) {
    for (const [key, value] of Object.entries(MEDIA_PROXY_SECURITY_HEADERS)) {
      response.headers.set(key, value);
    }
    return response;
  }

  // Generate a per-request nonce for CSP in SSR mode (not static export).
  // The nonce is forwarded via x-nonce so layout.tsx can apply it to the
  // inline theme script, replacing 'unsafe-inline' with 'nonce-<value>'.
  const nonce =
    !IS_STATIC_EXPORT && isProd ? generateBase64Nonce() : undefined;

  const headers = buildSecurityHeaders(isProd, nonce);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  if (nonce) {
    response.headers.set("x-nonce", nonce);
  }
  return response;
}

function isMiddlewareAuthEnabled(): boolean {
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
      process.env.FIREBASE_PROJECT_ID?.trim(),
  );
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  if (isMiddlewareAuthEnabled() && isProtectedTeacherPage(pathname)) {
    const sessionCookie = request.cookies.get(
      FIREBASE_SESSION_COOKIE_NAME,
    )?.value;
    if (!hasPlausibleJwtStructure(sessionCookie)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      const safeNext = sanitizeNextPath(`${pathname}${search}`);
      loginUrl.search =
        safeNext && safeNext !== "/"
          ? `?next=${encodeURIComponent(safeNext)}`
          : "";
      const redirectRes = NextResponse.redirect(loginUrl);
      return applySecurityHeaders("/login", redirectRes);
    }
  }

  const response = NextResponse.next();
  return applySecurityHeaders(pathname, response);
}

export const config = {
  matcher: ["/:path*"],
};

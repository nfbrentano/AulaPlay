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

export function applySecurityHeaders(
  pathname: string,
  response: NextResponse,
  isProd = process.env.NODE_ENV === "production",
): NextResponse {
  const headers = pathname.startsWith("/api/media-proxy")
    ? MEDIA_PROXY_SECURITY_HEADERS
    : buildSecurityHeaders(isProd);

  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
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

import { NextRequest, NextResponse } from "next/server";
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

export function middleware(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  return applySecurityHeaders(request.nextUrl.pathname, response);
}

export const config = {
  matcher: ["/:path*"],
};

export interface SecurityHeaderEntry {
  key: string;
  value: string;
}

export function buildSecurityHeaders(
  isProd: boolean,
  nonce?: string,
): Record<string, string> {
  // In production with a nonce, replace 'unsafe-inline' with the nonce so that
  // only the explicitly nonced inline script (the theme pre-hydration script)
  // is allowed. Without a nonce (static export or dev), fall back to
  // 'unsafe-inline' so the app keeps working.
  const scriptSrc = isProd
    ? nonce
      ? `'self' 'nonce-${nonce}' https://apis.google.com https://accounts.google.com https://www.gstatic.com`
      : "'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com"
    : "'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com";

  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.googleusercontent.com",
    "font-src 'self'",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com wss://*.firebaseio.com wss://*.googleapis.com http://127.0.0.1:9099 http://127.0.0.1:8080",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

export const MEDIA_PROXY_SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

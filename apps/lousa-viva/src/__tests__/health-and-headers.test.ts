import { describe, expect, it } from "vitest";
import { NextResponse } from "next/server";
import { GET as healthGet } from "@/app/api/health/route";
import { applySecurityHeaders } from "@/middleware";
import { buildSecurityHeaders } from "@/lib/security-headers";

describe("Health endpoint & security headers", () => {
  it("CT01: /api/health returns 200 { status: 'ok' }", async () => {
    const response = await healthGet();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("CT08: applies nosniff, no-referrer, and strict CSP frame-ancestors headers", () => {
    const prodHeaders = buildSecurityHeaders(true);
    expect(prodHeaders["X-Content-Type-Options"]).toBe("nosniff");
    expect(prodHeaders["Referrer-Policy"]).toBe("no-referrer");
    expect(prodHeaders["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(prodHeaders["Content-Security-Policy"]).not.toContain(
      "'unsafe-eval'",
    );

    const response = NextResponse.next();
    applySecurityHeaders("/", response, true);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'self'",
    );
  });
});

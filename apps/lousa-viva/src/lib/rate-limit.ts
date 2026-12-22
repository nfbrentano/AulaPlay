import { isIP } from "node:net";
import type { SessionStore } from "@lousa-viva/contracts";
import {
  getAiProxyServerKeyRateLimit,
  getIngestRateLimitMax,
  getIngestRateLimitWindowSeconds,
  getTrustedProxyCount,
} from "./env";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

export function getClientIp(
  request: Request,
  trustedProxyCount: number = getTrustedProxyCount(),
): string {
  const safeProxyCount =
    Number.isInteger(trustedProxyCount) && trustedProxyCount >= 0
      ? trustedProxyCount
      : 1;

  if (safeProxyCount > 0) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const parts = forwarded
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0);
      const targetIndex = parts.length - safeProxyCount;
      if (targetIndex >= 0 && targetIndex < parts.length) {
        const candidate = parts[targetIndex]!;
        if (isIP(candidate) !== 0) {
          return candidate;
        }
      }
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp) !== 0) {
    return realIp;
  }

  return "127.0.0.1";
}

export async function checkIngestRateLimit(
  request: Request,
  store: SessionStore,
  options?: { maxRequests?: number; windowSeconds?: number },
): Promise<RateLimitResult> {
  const limit = options?.maxRequests ?? getIngestRateLimitMax();
  const windowSeconds =
    options?.windowSeconds ?? getIngestRateLimitWindowSeconds();
  const ip = getClientIp(request);
  const key = `ratelimit:ingest:${ip}`;

  const count = await store.increment(key, windowSeconds);
  return {
    allowed: count <= limit,
    count,
    limit,
    retryAfterSeconds: windowSeconds,
  };
}

export async function checkAiProxyRateLimit(
  uid: string,
  store: SessionStore,
  options?: { maxRequests?: number; windowSeconds?: number },
): Promise<RateLimitResult> {
  const limit = options?.maxRequests ?? getAiProxyServerKeyRateLimit();
  const windowSeconds = options?.windowSeconds ?? 3600;
  const key = `ratelimit:aiproxy:${uid}`;

  const count = await store.increment(key, windowSeconds);
  return {
    allowed: count <= limit,
    count,
    limit,
    retryAfterSeconds: windowSeconds,
  };
}

export function rateLimitErrorResponse(retryAfterSeconds: number): Response {
  return Response.json(
    {
      error: "RATE_LIMITED",
      message: "Limite de requisições excedido. Aguarde antes de tentar novamente.",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

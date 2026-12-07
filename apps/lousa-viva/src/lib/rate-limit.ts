import type { SessionStore } from "@lousa-viva/contracts";
import {
  getIngestRateLimitMax,
  getIngestRateLimitWindowSeconds,
} from "./env";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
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

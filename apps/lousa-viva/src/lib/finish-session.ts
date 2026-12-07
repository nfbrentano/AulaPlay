import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import {
  DEFAULT_SESSION_TTL_SECONDS,
  GameSessionSummarySchema,
  type GameSession,
  type GameSessionSummary,
  type SessionStore,
} from "@lousa-viva/contracts";
import { getAllowedWebhookHosts } from "./env";
import { HOST_SECRET_COOKIE_NAME } from "./ingest-service";
import { isHostAllowed, isPrivateOrReservedIp } from "./media-proxy";
import { sanitizeWebhookSummaryPayload } from "./pedagogical-report";
import { getSessionStore } from "./session-store";

export const WEBHOOK_TIMEOUT_MS = 4_000;

export interface FinishSessionDependencies {
  sessionStore?: SessionStore;
  fetchImpl?: typeof fetch;
  allowedWebhookHosts?: string[];
  webhookTimeoutMs?: number;
  isProd?: boolean;
  awaitWebhook?: boolean;
}

function extractCookieValue(
  cookieHeader: string | null,
  cookieName: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    if (name === cookieName) {
      return trimmed.slice(eqIdx + 1).trim();
    }
  }
  return null;
}

function verifyHostSecret(rawSecret: string | null, expectedHash: string): boolean {
  if (!rawSecret) return false;
  const computedHex = createHash("sha256").update(rawSecret).digest("hex");
  const actualBuf = Buffer.from(computedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHash, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function isAuthorizedWebhookTarget(
  rawUrl: string,
  allowedWebhookHosts: string[],
  isProd: boolean,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isLocalDev =
    !isProd &&
    parsed.protocol === "http:" &&
    (hostname === "localhost" || hostname === "127.0.0.1");

  if (isLocalDev) {
    return true;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (isIP(hostname) !== 0 && isPrivateOrReservedIp(hostname)) {
    return false;
  }

  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    return false;
  }

  return isHostAllowed(hostname, allowedWebhookHosts);
}

async function dispatchCallbackWebhook(
  webhook: NonNullable<GameSession["callbackWebhook"]>,
  summary: GameSessionSummary,
  deps: {
    fetchImpl: typeof fetch;
    allowedWebhookHosts: string[];
    webhookTimeoutMs: number;
    isProd: boolean;
  },
): Promise<void> {
  if (
    !isAuthorizedWebhookTarget(
      webhook.url,
      deps.allowedWebhookHosts,
      deps.isProd,
    )
  ) {
    console.warn("[lousa-viva] Blocked unauthorized callbackWebhook host", {
      sessionId: summary.sessionId,
    });
    return;
  }

  const cleanPayload = sanitizeWebhookSummaryPayload(summary);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error("WEBHOOK_TIMEOUT"));
  }, deps.webhookTimeoutMs);

  try {
    const response = await deps.fetchImpl(webhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${webhook.token}`,
      },
      body: JSON.stringify(cleanPayload),
      redirect: "manual",
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn("[lousa-viva] callbackWebhook returned non-OK status", {
        sessionId: summary.sessionId,
        status: response.status,
      });
    }
  } catch (error) {
    console.warn("[lousa-viva] callbackWebhook dispatch failed", {
      sessionId: summary.sessionId,
      reason: error instanceof Error ? error.name : "unknown_error",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function handleFinishSessionRequest(
  request: Request,
  sessionId: string,
  deps: FinishSessionDependencies = {},
): Promise<Response> {
  const store = deps.sessionStore ?? getSessionStore();
  const session = await store.get<GameSession>(`session:${sessionId}`);
  if (!session) {
    return Response.json(
      { error: "SESSION_NOT_FOUND", message: "Sessão não encontrada ou expirada." },
      { status: 404 },
    );
  }

  const hostSecret = extractCookieValue(
    request.headers.get("cookie"),
    HOST_SECRET_COOKIE_NAME,
  );
  if (!verifyHostSecret(hostSecret, session.hostSecretHash)) {
    return Response.json(
      { error: "UNAUTHORIZED", message: "Credencial do anfitrião ausente ou inválida." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "INVALID_JSON", message: "Corpo JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = GameSessionSummarySchema.safeParse(body);
  if (!parsed.success || parsed.data.sessionId !== sessionId) {
    return Response.json(
      { error: "INVALID_SUMMARY", message: "Resumo pedagógico inválido." },
      { status: 400 },
    );
  }

  const cleanSummary = sanitizeWebhookSummaryPayload(parsed.data);
  await store.set(
    `summary:${sessionId}`,
    cleanSummary,
    DEFAULT_SESSION_TTL_SECONDS,
  );

  const isProd = deps.isProd ?? process.env.NODE_ENV === "production";
  const allowedWebhookHosts =
    deps.allowedWebhookHosts ?? getAllowedWebhookHosts();
  const webhookTimeoutMs = deps.webhookTimeoutMs ?? WEBHOOK_TIMEOUT_MS;
  const fetchImpl = deps.fetchImpl ?? fetch;

  let webhookQueued = false;
  if (session.callbackWebhook) {
    webhookQueued = isAuthorizedWebhookTarget(
      session.callbackWebhook.url,
      allowedWebhookHosts,
      isProd,
    );

    const dispatchPromise = dispatchCallbackWebhook(
      session.callbackWebhook,
      cleanSummary,
      {
        fetchImpl,
        allowedWebhookHosts,
        webhookTimeoutMs,
        isProd,
      },
    );

    if (deps.awaitWebhook) {
      await dispatchPromise;
    } else {
      void dispatchPromise;
    }
  }

  return Response.json(
    {
      status: "ok",
      summarySaved: true,
      webhookQueued,
    },
    { status: 200 },
  );
}

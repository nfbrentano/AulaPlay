import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  InMemorySessionStore,
  type GameSession,
  type GameSessionSummary,
} from "@lousa-viva/contracts";
import { HOST_SECRET_COOKIE_NAME } from "@/lib/ingest-service";
import { handleFinishSessionRequest } from "@/lib/finish-session";

function createStoredSession(
  secret: string,
  callbackWebhook?: { url: string; token: string },
): GameSession {
  const now = "2026-11-26T13:00:00.000Z";
  const expires = "2026-11-27T13:00:00.000Z";
  return {
    sessionId: "sess_finish_1",
    hostSecretHash: createHash("sha256").update(secret).digest("hex"),
    source: "stacy_api",
    ...(callbackWebhook ? { callbackWebhook } : {}),
    createdAt: now,
    expiresAt: expires,
    gameDeck: {
      deckId: "deck_1",
      lessonId: "lsn_1",
      contentHash: "a".repeat(64),
      title: "Aula Teste",
      metadata: {
        bnccCodes: ["EF06CI05"],
        extractionMode: "deterministic",
      },
      createdAt: now,
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Pergunta 1?",
          options: [
            { id: "A", text: "Sim" },
            { id: "B", text: "Não" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
      ],
    },
  };
}

function createSummaryPayload(): GameSessionSummary {
  return {
    sessionId: "sess_finish_1",
    deckId: "deck_1",
    lessonId: "lsn_1",
    lessonTitle: "Aula Teste",
    bnccCodes: ["EF06CI05"],
    mode: "teams_board",
    dynamic: "team_battle",
    totalParticipants: 4,
    overallAccuracy: 75,
    questionStats: [
      {
        questionId: "q1",
        prompt: "Pergunta 1?",
        correctOptionId: "A",
        bnccCode: "EF06CI05",
        totalAnswers: 4,
        correctAnswers: 3,
        accuracyPercent: 75,
      },
    ],
    completedAt: "2026-11-26T13:05:00.000Z",
    durationSeconds: 120,
  };
}

describe("POST /api/sessions/[sessionId]/finish & anti-SSRF webhook", () => {
  it("CT06: authenticates host cookie, stores summary, and dispatches PII-free authorized webhook", async () => {
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const hostSecret = "host_secret_value_123";
    const webhookToken = "wh_bearer_secret_456";

    try {
      await store.set(
        "session:sess_finish_1",
        createStoredSession(hostSecret, {
          url: "https://api.e-stacy.com.br/webhooks/lousa",
          token: webhookToken,
        }),
        86400,
      );

      // Missing cookie -> 401
      const unauthRes = await handleFinishSessionRequest(
        new Request("http://localhost:3000/api/sessions/sess_finish_1/finish", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(createSummaryPayload()),
        }),
        "sess_finish_1",
        { sessionStore: store },
      );
      expect(unauthRes.status).toBe(401);

      const mockFetch = vi.fn<typeof fetch>(async () => {
        return new Response(JSON.stringify({ received: true }), { status: 200 });
      });

      const payloadWithExtraPii = {
        ...createSummaryPayload(),
        studentNicknames: ["Coruja Criativa", "Tigre Veloz"],
      };

      const okRes = await handleFinishSessionRequest(
        new Request("http://localhost:3000/api/sessions/sess_finish_1/finish", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `${HOST_SECRET_COOKIE_NAME}=${hostSecret}`,
          },
          body: JSON.stringify(payloadWithExtraPii),
        }),
        "sess_finish_1",
        {
          sessionStore: store,
          fetchImpl: mockFetch,
          allowedWebhookHosts: ["api.e-stacy.com.br"],
          isProd: true,
          awaitWebhook: true,
        },
      );

      expect(okRes.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      const [targetUrl, init] = mockFetch.mock.calls[0]!;
      expect(targetUrl).toBe("https://api.e-stacy.com.br/webhooks/lousa");
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        `Bearer ${webhookToken}`,
      );
      const sentBody = String(init?.body);
      expect(sentBody).not.toContain("Coruja Criativa");
      expect(sentBody).not.toContain("studentNicknames");

      const savedSummary = await store.get<GameSessionSummary>(
        "summary:sess_finish_1",
      );
      expect(savedSummary?.overallAccuracy).toBe(75);
    } finally {
      store.dispose();
    }
  });

  it("CT07: blocks unauthorized webhook hosts (0 outbound calls) and survives 500/timeout without leaking token", async () => {
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const hostSecret = "host_secret_value_abc";
    const webhookToken = "super_secret_webhook_token_do_not_log";

    try {
      // (a) Disallowed webhook host -> 0 outbound calls, still returns 200
      await store.set(
        "session:sess_finish_1",
        createStoredSession(hostSecret, {
          url: "https://evil.example.com/hook",
          token: webhookToken,
        }),
        86400,
      );

      const blockedFetch = vi.fn<typeof fetch>();
      const resA = await handleFinishSessionRequest(
        new Request("http://localhost:3000/api/sessions/sess_finish_1/finish", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `${HOST_SECRET_COOKIE_NAME}=${hostSecret}`,
          },
          body: JSON.stringify(createSummaryPayload()),
        }),
        "sess_finish_1",
        {
          sessionStore: store,
          fetchImpl: blockedFetch,
          allowedWebhookHosts: ["api.e-stacy.com.br"],
          isProd: true,
          awaitWebhook: true,
        },
      );
      expect(resA.status).toBe(200);
      expect(blockedFetch).not.toHaveBeenCalled();

      // (b) Authorized host timing out (>4s simulated at 30ms) -> 200 & token absent from logs
      await store.set(
        "session:sess_finish_1",
        createStoredSession(hostSecret, {
          url: "https://api.e-stacy.com.br/slow-hook",
          token: webhookToken,
        }),
        86400,
      );

      const slowFetch = vi.fn<typeof fetch>(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      );

      const resB = await handleFinishSessionRequest(
        new Request("http://localhost:3000/api/sessions/sess_finish_1/finish", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            cookie: `${HOST_SECRET_COOKIE_NAME}=${hostSecret}`,
          },
          body: JSON.stringify(createSummaryPayload()),
        }),
        "sess_finish_1",
        {
          sessionStore: store,
          fetchImpl: slowFetch,
          allowedWebhookHosts: ["api.e-stacy.com.br"],
          webhookTimeoutMs: 30,
          isProd: true,
          awaitWebhook: true,
        },
      );
      expect(resB.status).toBe(200);
      expect(slowFetch).toHaveBeenCalledTimes(1);

      const loggedText = warnSpy.mock.calls.flat().map(String).join(" ");
      expect(loggedText).not.toContain(webhookToken);
    } finally {
      warnSpy.mockRestore();
      store.dispose();
    }
  });
});

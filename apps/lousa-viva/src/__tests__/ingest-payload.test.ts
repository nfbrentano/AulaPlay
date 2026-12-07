import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import { QuizExtractor } from "@lousa-viva/quiz-extractor";
import { POST as ingestPayloadPost } from "@/app/api/ingest/payload/route";
import { POST as ingestDocumentPost } from "@/app/api/ingest/document/route";
import { POST as ingestStacyPost } from "@/app/api/ingest/stacy/route";
import { GET as getSession } from "@/app/api/sessions/[sessionId]/route";
import { GET as getDeck } from "@/app/api/decks/[deckId]/route";
import { DEMO_LESSONS } from "@/data/demo-lessons";
import {
  HOST_SECRET_COOKIE_NAME,
  ingestCanonicalPayload,
  toErrorResponse,
} from "@/lib/ingest-service";
import { checkIngestRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";

describe("Ingest payload, sessions, rate limit & image policy", () => {
  beforeEach(() => {
    process.env.MEDIA_PROXY_SECRET = "test-media-secret-32-chars-minimum";
    process.env.ALLOWED_MEDIA_HOSTS = "cdn.e-stacy.com.br";
    process.env.ALLOWED_STACY_ORIGINS =
      "https://beta.e-stacy.com.br,http://localhost:3000";
    globalThis.__lousaSessionStore = new InMemorySessionStore({
      sweepIntervalMs: 0,
    });
  });

  it("CT01 & CT02: ingests demo/valid payload, sets HttpOnly cookie, and hides secrets on GET /api/sessions/[id]", async () => {
    const demoPayload = {
      ...DEMO_LESSONS[0]!.payload,
      returnUrl: "https://beta.e-stacy.com.br/aula/8742",
      callbackWebhook: {
        url: "https://api.e-stacy.com.br/webhooks/finish",
        token: "secret_webhook_token",
      },
    };

    const req = new Request("http://localhost:3000/api/ingest/payload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.1.1.1",
      },
      body: JSON.stringify(demoPayload),
    });

    const response = await ingestPayloadPost(req);
    expect(response.status).toBe(201);

    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${HOST_SECRET_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const body = (await response.json()) as {
      sessionId: string;
      gameDeck: { deckId: string; questions: unknown[] };
    };
    expect(body.sessionId).toMatch(/^sess_/);
    expect(body.gameDeck.questions.length).toBe(5);

    const sessionResponse = await getSession(
      new Request(`http://localhost:3000/api/sessions/${body.sessionId}`),
      { params: Promise.resolve({ sessionId: body.sessionId }) },
    );
    expect(sessionResponse.status).toBe(200);
    const sessionJson = (await sessionResponse.json()) as Record<string, unknown>;
    expect(sessionJson).not.toHaveProperty("hostSecretHash");
    expect(sessionJson).not.toHaveProperty("callbackWebhook");
    expect(sessionJson.returnUrl).toBe("https://beta.e-stacy.com.br/aula/8742");

    const deckResponse = await getDeck(
      new Request(`http://localhost:3000/api/decks/${body.gameDeck.deckId}`),
      { params: Promise.resolve({ deckId: body.gameDeck.deckId }) },
    );
    expect(deckResponse.status).toBe(200);
  });

  it("CT03: rejects >512 KB payloads (413), malformed JSON (400), and invalid schema (400)", async () => {
    const hugeText = "x".repeat(600 * 1024);
    const oversizedReq = new Request("http://localhost:3000/api/ingest/payload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.1.1.2",
      },
      body: JSON.stringify({ hugeText }),
    });
    expect((await ingestPayloadPost(oversizedReq)).status).toBe(413);

    const malformedReq = new Request("http://localhost:3000/api/ingest/payload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.1.1.2",
      },
      body: "{ broken json",
    });
    expect((await ingestPayloadPost(malformedReq)).status).toBe(400);

    const invalidSchemaReq = new Request(
      "http://localhost:3000/api/ingest/payload",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.1.1.2",
        },
        body: JSON.stringify({
          schemaVersion: "1.0",
          source: "manual_import",
          lesson: { id: "1", title: "Sem slides" },
          slides: [],
        }),
      },
    );
    expect((await ingestPayloadPost(invalidSchemaReq)).status).toBe(400);
  });

  it("CT11: enforces shared IP rate limit across /api/ingest/* routes (21st returns 429)", async () => {
    const store = globalThis.__lousaSessionStore!;
    const ip = "203.0.113.55";

    for (let i = 1; i <= 20; i += 1) {
      const check = await checkIngestRateLimit(
        new Request("http://localhost:3000/api/ingest/payload", {
          headers: { "x-forwarded-for": ip },
        }),
        store,
        { maxRequests: 20, windowSeconds: 600 },
      );
      expect(check.allowed).toBe(true);
    }

    // 21st request across any /api/ingest/* route gets 429 + Retry-After
    const responses = await Promise.all([
      ingestPayloadPost(
        new Request("http://localhost:3000/api/ingest/payload", {
          method: "POST",
          headers: { "x-forwarded-for": ip, "content-type": "application/json" },
          body: "{}",
        }),
      ),
      ingestDocumentPost(
        new Request("http://localhost:3000/api/ingest/document", {
          method: "POST",
          headers: { "x-forwarded-for": ip, "content-type": "application/json" },
          body: "{}",
        }),
      ),
      ingestStacyPost(
        new Request("http://localhost:3000/api/ingest/stacy", {
          method: "POST",
          headers: { "x-forwarded-for": ip, "content-type": "application/json" },
          body: "{}",
        }),
      ),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(429);
      expect(res.headers.get("retry-after")).toBeTruthy();
    }

    const helperRes = rateLimitErrorResponse(600);
    expect(helperRes.status).toBe(429);
  });

  it("CT13: maps QuizExtractor 422/503 errors, preserves /demos/... and strips unauthorized imageUrl hosts", async () => {
    // 422 NO_EXTRACTABLE_CONTENT
    const emptyCoverReq = new Request("http://localhost:3000/api/ingest/payload", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.1.1.3",
      },
      body: JSON.stringify({
        schemaVersion: "1.0",
        source: "manual_import",
        lesson: { id: "empty", title: "Aula 1" },
        slides: [{ index: 1, kind: "cover", title: "Aula 1", bodyText: "Slide 1" }],
      }),
    });
    expect((await ingestPayloadPost(emptyCoverReq)).status).toBe(422);

    // 503 AI_EXTRACTION_UNAVAILABLE
    const failingExtractor = new QuizExtractor({
      aiGenerator: {
        generate: vi.fn(async () => {
          throw new Error("AI down");
        }),
      },
    });
    let caught: unknown;
    try {
      await ingestCanonicalPayload(
        {
          schemaVersion: "1.0",
          source: "manual_import",
          lesson: { id: "expo", title: "Aula Expositiva" },
          slides: [
            {
              index: 1,
              kind: "content",
              title: "Introdução à Fotossíntese",
              bodyText:
                "As plantas produzem energia química a partir da luz solar nos cloroplastos das folhas verdes durante o dia.",
            },
          ],
        },
        { quizExtractor: failingExtractor },
      );
    } catch (err) {
      caught = err;
    }
    expect(toErrorResponse(caught).status).toBe(503);

    // Image policy: /demos/... preserved, allowed CDN signed, unauthorized host dropped
    const mediaResult = await ingestCanonicalPayload({
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: { id: "media", title: "Teste de Imagens" },
      slides: [
        {
          index: 1,
          kind: "quiz",
          imageUrl: "/demos/sistema-solar.png",
          structuredQuiz: {
            question: "Pergunta 1 com asset local?",
            options: ["Sim", "Não"],
            correctIndex: 0,
          },
        },
        {
          index: 2,
          kind: "quiz",
          imageUrl: "https://cdn.e-stacy.com.br/foto.png",
          structuredQuiz: {
            question: "Pergunta 2 com CDN autorizada?",
            options: ["Sim", "Não"],
            correctIndex: 0,
          },
        },
        {
          index: 3,
          kind: "quiz",
          imageUrl: "https://untrusted-cdn.example.com/foto.png",
          structuredQuiz: {
            question: "Pergunta 3 com host não autorizado?",
            options: ["Sim", "Não"],
            correctIndex: 0,
          },
        },
      ],
    });

    expect(mediaResult.gameDeck.questions[0]?.imageUrl).toBe(
      "/demos/sistema-solar.png",
    );
    expect(mediaResult.gameDeck.questions[1]?.imageUrl).toContain(
      "/api/media-proxy?",
    );
    expect(mediaResult.gameDeck.questions[2]?.imageUrl).toBeUndefined();
  });

  it("maps cross-realm QuizExtractionError-shaped failures to 503 instead of 500", async () => {
    class ForeignQuizExtractionError extends Error {
      readonly code = "AI_EXTRACTION_UNAVAILABLE";
      readonly httpStatus = 503 as const;

      constructor() {
        super(
          "Não foi possível gerar perguntas via IA no momento e a aula não possui questões prontas.",
        );
        this.name = "QuizExtractionError";
      }
    }

    const crossRealmExtractor = {
      extract: vi.fn(async () => {
        throw new ForeignQuizExtractionError();
      }),
    } as unknown as QuizExtractor;

    let caught: unknown;
    try {
      await ingestCanonicalPayload(
        {
          schemaVersion: "1.0",
          source: "bookmarklet",
          lesson: { id: "bm_foreign", title: "Aula Expositiva" },
          slides: [
            {
              index: 1,
              kind: "content",
              bodyText:
                "Conteúdo expositivo suficiente sem questões estruturadas.",
            },
          ],
        },
        { quizExtractor: crossRealmExtractor },
      );
    } catch (err) {
      caught = err;
    }

    const res = toErrorResponse(caught);
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("AI_EXTRACTION_UNAVAILABLE");
  });
});

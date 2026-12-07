import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import { GET as mockStacyGet } from "@/app/api/dev/mock-stacy/api/v1/external/lessons/[lessonId]/route";
import { POST as ingestStacyPost } from "@/app/api/ingest/stacy/route";
import { DEMO_LESSONS } from "@/data/demo-lessons";
import {
  encodePayloadToBase64Url,
  extractFragmentPayloadFromHash,
  extractTokenFromLocation,
  isOriginAllowed,
  isValidPostMessagePayloadEvent,
  stripSensitiveParamsFromUrl,
} from "@/lib/launch-protocol";
import { POST as ingestPayloadPost } from "@/app/api/ingest/payload/route";
import { hydrateMatchFromIngest, loadMatchState } from "@/lib/match-storage";
import { fetchStacyLesson, validateLessonId } from "@/lib/stacy-api-client";
import { validatePin, validateReturnUrl } from "@/lib/url-safety";

describe("Level 1/2 security, Stacy API client, PIN & simulator guard", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ALLOWED_STACY_ORIGINS =
      "https://beta.e-stacy.com.br,http://localhost:3000";
    globalThis.__lousaSessionStore = new InMemorySessionStore({
      sweepIntervalMs: 0,
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("CT07: discards postMessage payloads from unauthorized origins or mismatched nonces", () => {
    const allowed = ["https://beta.e-stacy.com.br", "http://localhost:3000"];

    const badOrigin = isValidPostMessagePayloadEvent(
      {
        origin: "https://attacker.example.com",
        data: { type: "STACY_LESSON_PAYLOAD", nonce: "n1", payload: {} },
      },
      "n1",
      allowed,
    );
    expect(badOrigin.ok).toBe(false);

    const badNonce = isValidPostMessagePayloadEvent(
      {
        origin: "https://beta.e-stacy.com.br",
        data: { type: "STACY_LESSON_PAYLOAD", nonce: "wrong", payload: {} },
      },
      "n1",
      allowed,
    );
    expect(badNonce.ok).toBe(false);

    const valid = isValidPostMessagePayloadEvent(
      {
        origin: "https://beta.e-stacy.com.br",
        data: {
          type: "STACY_LESSON_PAYLOAD",
          nonce: "n1",
          payload: DEMO_LESSONS[0]!.payload,
        },
      },
      "n1",
      allowed,
    );
    expect(valid.ok).toBe(true);

    // Wildcard E-Stacy origin matching
    const wildcardAllowed = ["https://*.e-stacy.com.br", "http://localhost:3000"];
    expect(isOriginAllowed("https://staging.e-stacy.com.br", wildcardAllowed)).toBe(true);
    expect(isOriginAllowed("https://beta.e-stacy.com.br", wildcardAllowed)).toBe(true);
    expect(isOriginAllowed("https://evil-e-stacy.com.br", wildcardAllowed)).toBe(false);
    expect(isOriginAllowed("http://beta.e-stacy.com.br", wildcardAllowed)).toBe(false);
    expect(isOriginAllowed("https://attacker.example.com", wildcardAllowed)).toBe(false);
    expect(
      isValidPostMessagePayloadEvent(
        {
          origin: "https://staging.e-stacy.com.br",
          data: {
            type: "STACY_LESSON_PAYLOAD",
            nonce: "n1",
            payload: DEMO_LESSONS[0]!.payload,
          },
        },
        "n1",
        wildcardAllowed,
      ).ok,
    ).toBe(true);
  });

  it("CT08: rejects invalid lessonId, extracts & strips token from URL, and ingests Level 2 response", async () => {
    // Reject path traversal lessonId
    const badReq = new Request("http://localhost:3000/api/ingest/stacy", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.3.3.1",
      },
      body: JSON.stringify({
        lessonId: "../admin",
        token: "jwt_valido",
      }),
    });
    expect((await ingestStacyPost(badReq)).status).toBe(400);
    expect(() => validateLessonId("../admin")).toThrow();

    // Token extraction and URL stripping
    const rawHref =
      "https://lousa.stacy-addons.app/launch?lessonId=lsn_8742&token=jwt_secret_123&returnUrl=https%3A%2F%2Fbeta.e-stacy.com.br%2Faula%2F8742";
    const parsedUrl = new URL(rawHref);
    expect(extractTokenFromLocation(parsedUrl.search, "")).toBe(
      "jwt_secret_123",
    );
    const cleaned = stripSensitiveParamsFromUrl(rawHref);
    expect(cleaned).not.toContain("token=");
    expect(cleaned).toContain("lessonId=lsn_8742");
    expect(cleaned).toContain("returnUrl=");

    // Level 2 local mock Stacy ingest succeeds in-process without loopback HTTP
    process.env.STACY_API_BASE_URL = "http://localhost:3000/api/dev/mock-stacy";
    process.env.ENABLE_STACY_SIMULATOR = "true";
    const okReq = new Request("http://localhost:3000/api/ingest/stacy", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "10.3.3.2",
      },
      body: JSON.stringify({
        lessonId: "lsn_8742",
        token: "mock_jwt_token_dev",
        returnUrl: "http://localhost:3000/dev/stacy-simulator",
      }),
    });
    const okRes = await ingestStacyPost(okReq);
    expect(okRes.status).toBe(201);
    expect(okRes.headers.get("set-cookie")).toContain("lousa_host_secret=");
    const okJson = (await okRes.json()) as {
      sessionId: string;
      gameDeck: { lessonId: string; questions: unknown[] };
    };
    expect(okJson.sessionId).toMatch(/^sess_/);
    expect(okJson.gameDeck.lessonId).toBe("lsn_8742");
    expect(okJson.gameDeck.questions.length).toBeGreaterThanOrEqual(3);
  });

  it("CT09: maps Stacy API 401/403/404/timeout errors, blocks malicious returnUrl, and never logs token", async () => {
    const logSpy = vi.spyOn(console, "log");
    const errSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");
    const secretToken = "fake_jwt_never_log_this";

    await expect(
      fetchStacyLesson("lsn_1", secretToken, {
        baseUrl: "https://api.e-stacy.com.br",
        fetchImpl: async () => new Response(null, { status: 401 }),
      }),
    ).rejects.toMatchObject({ status: 401 });

    await expect(
      fetchStacyLesson("lsn_1", secretToken, {
        baseUrl: "https://api.e-stacy.com.br",
        fetchImpl: async () => new Response(null, { status: 403 }),
      }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      fetchStacyLesson("lsn_1", secretToken, {
        baseUrl: "https://api.e-stacy.com.br",
        fetchImpl: async () => new Response(null, { status: 404 }),
      }),
    ).rejects.toMatchObject({ status: 404 });

    // Timeout (>6s simulated at 30ms) maps to 502 without retrying
    const timeoutFetch = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    await expect(
      fetchStacyLesson("lsn_1", secretToken, {
        baseUrl: "https://api.e-stacy.com.br",
        fetchImpl: timeoutFetch,
        timeoutMs: 30,
      }),
    ).rejects.toMatchObject({ status: 502 });
    expect(timeoutFetch).toHaveBeenCalledTimes(1);

    // Safe vs malicious returnUrl
    const allowed = ["https://beta.e-stacy.com.br"];
    expect(
      validateReturnUrl("https://beta.e-stacy.com.br/aula/1", allowed, false),
    ).toBe("https://beta.e-stacy.com.br/aula/1");
    expect(
      validateReturnUrl("javascript:alert(1)", allowed, false),
    ).toBeUndefined();
    expect(
      validateReturnUrl("https://evil.example.com/phish", allowed, false),
    ).toBeUndefined();

    // Ensure token was never logged
    const allLogs = [
      ...logSpy.mock.calls,
      ...errSpy.mock.calls,
      ...warnSpy.mock.calls,
    ]
      .flat()
      .map(String)
      .join(" ");
    expect(allLogs).not.toContain(secretToken);
  });

  it("CT12: validates 6-digit student PIN format", () => {
    expect(validatePin("12")).toBeNull();
    expect(validatePin("abcdef")).toBeNull();
    expect(validatePin("482910")).toBe("482910");
  });

  it("CT15: returns 404 for simulator/mock API in production when ENABLE_STACY_SIMULATOR is off", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV =
      "production";
    delete process.env.ENABLE_STACY_SIMULATOR;

    const prodResponse = await mockStacyGet(
      new Request(
        "http://localhost:3000/api/dev/mock-stacy/api/v1/external/lessons/lsn_1",
        { headers: { authorization: "Bearer test" } },
      ),
      { params: Promise.resolve({ lessonId: "lsn_1" }) },
    );
    expect(prodResponse.status).toBe(404);

    // Also verify page guard throws Next.js notFound()
    const { default: SimulatorPage } = await import(
      "@/app/dev/stacy-simulator/page"
    );
    expect(() => SimulatorPage()).toThrow();
  });

  it("decodes #payload= fragment without window.opener, coerces native E-Stacy payloads, and hydrates Lobby client storage", async () => {
    const nativeStacyPayload = {
      id: 43118,
      title: "Revolução Francesa — 8º Ano",
      returnUrl: "https://beta.e-stacy.com.br/pt/app/slide/43118",
      slides: [
        {
          index: 0,
          html: "<h2>Questão 1</h2><p>Qual evento marcou o início em 1789?</p><p>A) Congresso de Viena</p><p>B) Queda da Bastilha</p><p>C) Era Napoleônica</p><p>D) Tratado de Versalhes</p><p>Gabarito: B</p>",
        },
      ],
    };

    const encoded = encodePayloadToBase64Url(nativeStacyPayload);
    const launchHref = `http://localhost:3000/launch?mode=fragment#payload=${encoded}`;
    const cleanedUrl = stripSensitiveParamsFromUrl(launchHref);
    expect(cleanedUrl).not.toContain("payload=");
    expect(cleanedUrl).toBe("/launch?mode=fragment");

    const extracted = extractFragmentPayloadFromHash(`#payload=${encoded}`);
    expect(extracted).toMatchObject({ present: true, ok: true });

    const corrupted = extractFragmentPayloadFromHash("#payload=%%%invalid%%%");
    expect(corrupted).toMatchObject({ present: true, ok: false });

    const ingestRes = await ingestPayloadPost(
      new Request("http://localhost:3000/api/ingest/payload", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.9.9.1",
        },
        body: JSON.stringify(nativeStacyPayload),
      }),
    );
    expect(ingestRes.status).toBe(201);
    const ingestJson = (await ingestRes.json()) as {
      sessionId: string;
      gameDeck: Parameters<typeof hydrateMatchFromIngest>[0]["gameDeck"];
    };
    expect(ingestJson.gameDeck.lessonId).toBe("43118");
    expect(ingestJson.gameDeck.questions).toHaveLength(1);
    expect(ingestJson.gameDeck.questions[0]?.correctOptionId).toBe("B");
    expect(ingestJson.gameDeck.questions[0]?.options[3]?.text).toBe(
      "Tratado de Versalhes",
    );

    // Client storage hydration before navigating to /lobby/[sessionId]
    const fakeMap = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => fakeMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        fakeMap.set(k, v);
      },
    } as unknown as Storage;

    hydrateMatchFromIngest(
      {
        sessionId: ingestJson.sessionId,
        gameDeck: ingestJson.gameDeck,
        source: "bookmarklet",
      },
      { session: fakeStorage, local: fakeStorage },
    );
    const loaded = loadMatchState(ingestJson.sessionId, {
      session: fakeStorage,
      local: fakeStorage,
    });
    expect(loaded?.lessonTitle).toBe("Revolução Francesa — 8º Ano");
    expect(loaded?.questions).toHaveLength(1);
  });
});

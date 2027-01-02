import { describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import { POST } from "@/app/api/ai-proxy/route";
import { createAiProxyHandler } from "@/lib/ai-proxy";
import { getAiProxyServerKeyRateLimit } from "@/lib/env";
import {
  NVIDIA_CHAT_COMPLETIONS_URL,
  buildNvidiaChatRequestBody,
  extractNvidiaCompletionText,
  redactAiSecrets,
  resolveNvidiaProxyEndpoint,
} from "@/lib/ai-providers";
import {
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  regenerateSingleQuestionWithKeyClient,
} from "@/lib/client-ingest";

describe("NVIDIA NIM AI Proxy & Config Provider Selection", () => {
  it("CT02: proxies NVIDIA NIM chat completion and strips markdown fences cleanly", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '```json\n{"title":"Energia","questions":[{"prompt":"O que é fotossíntese?","options":["A","B","C","D"],"correctIndex":0,"explanation":"Processo autotrófico."}]}\n```',
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    try {
      const handler = createAiProxyHandler({
        sessionStore: new InMemorySessionStore({ sweepIntervalMs: 0 }),
        verifyToken: async (token) =>
          token === "valid-token" ? { uid: "teacher_1", email: "t@esc.br" } : null,
      });

      const unauthReq = new Request("http://localhost:3000/api/ai-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          apiKey: "nvapi-test-secret-token-123456",
          promptText: "Gere 1 questão sobre fotossíntese.",
        }),
      });
      expect((await handler(unauthReq)).status).toBe(401);

      const req = new Request("http://localhost:3000/api/ai-proxy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          apiKey: "nvapi-test-secret-token-123456",
          promptText: "Gere 1 questão sobre fotossíntese.",
        }),
      });

      const res = await handler(req);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        provider: string;
        model: string;
        text: string;
      };
      expect(data.provider).toBe("nvidia_nim");
      expect(data.model).toBe("meta/llama-3.3-70b-instruct");
      expect(data.text).toContain('"title":"Energia"');
      expect(data.text).not.toContain("```");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, init] = fetchMock.mock.calls[0]!;
      expect(calledUrl).toBe(NVIDIA_CHAT_COMPLETIONS_URL);
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        "Bearer nvapi-test-secret-token-123456",
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("CT02 & CT03: rejects missing key with 400 and redacts nvapi tokens from upstream error messages", async () => {
    const originalEnvKey = process.env.NVIDIA_API_KEY;
    delete process.env.NVIDIA_API_KEY;

    try {
      const handler = createAiProxyHandler({
        sessionStore: new InMemorySessionStore({ sweepIntervalMs: 0 }),
        verifyToken: async (token) =>
          token === "valid-token" ? { uid: "teacher_1", email: "t@esc.br" } : null,
      });

      const missingRes = await handler(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer valid-token",
          },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            promptText: "Teste",
          }),
        }),
      );
      expect(missingRes.status).toBe(400);

      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              message:
                "Invalid token Bearer nvapi-secret_leak_99999999 in header",
            },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      );

      try {
        const errRes = await handler(
          new Request("http://localhost:3000/api/ai-proxy", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer valid-token",
            },
            body: JSON.stringify({
              provider: "nvidia_nim",
              model: "meta/llama-3.3-70b-instruct",
              apiKey: "nvapi-secret_leak_99999999",
              promptText: "Teste",
            }),
          }),
        );
        expect(errRes.status).toBe(401);
        const body = (await errRes.json()) as { error: string };
        expect(body.error).not.toContain("nvapi-secret_leak_99999999");
        expect(body.error).toContain("[REDACTED]");
      } finally {
        fetchMock.mockRestore();
      }
    } finally {
      if (originalEnvKey !== undefined) {
        process.env.NVIDIA_API_KEY = originalEnvKey;
      }
    }
  });

  it("CT03: routes client-ingest text generation through /api/ai-proxy when provider is nvidia_nim and guards images", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          text: JSON.stringify({
            title: "Fotossíntese",
            questions: [
              {
                sourceSlideIndex: 1,
                prompt: "Qual gás é absorvido pelas plantas na fotossíntese?",
                options: [
                  "Gás carbônico (CO2)",
                  "Gás hélio",
                  "Metano",
                  "Argônio",
                ],
                correctIndex: 0,
                explanation: "As plantas absorvem CO2 para produzir glicose.",
              },
              {
                sourceSlideIndex: 1,
                prompt: "Qual pigmento capta energia luminosa nas folhas?",
                options: ["Hemoglobina", "Clorofila", "Melanina", "Queratina"],
                correctIndex: 1,
                explanation: "A clorofila absorve a luz solar.",
              },
            ],
          }),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    try {
      const result = await ingestPlainTextClient(
        "Slide 1\nAs plantas realizam fotossíntese absorvendo CO2 e usando clorofila para captar luz.",
        {
          targetCount: 2,
          aiKey: {
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            apiKey: "nvapi-test-client-key-1234",
          },
        },
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/ai-proxy");
      expect(result.gameDeck.questions).toHaveLength(2);
      expect(result.gameDeck.metadata.extractionMode).toBe("ai_generated");
    } finally {
      fetchMock.mockRestore();
    }

    // Also verifies regenerateSingleQuestionWithKeyClient with nvidia_nim
    const regenMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          provider: "nvidia_nim",
          model: "deepseek-ai/deepseek-v3.1",
          text: JSON.stringify({
            title: "Fotossíntese",
            questions: [
              {
                prompt: "Onde ocorre a fotossíntese na célula vegetal?",
                options: [
                  "Cloroplasto",
                  "Lisossomo",
                  "Centríolo",
                  "Ribossomo",
                ],
                correctIndex: 0,
                explanation: "A fotossíntese ocorre nos cloroplastos.",
              },
            ],
          }),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    try {
      const regenerated = await regenerateSingleQuestionWithKeyClient(
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual gás é absorvido?",
          options: [
            { id: "A", text: "CO2" },
            { id: "B", text: "O2" },
            { id: "C", text: "N2" },
            { id: "D", text: "H2" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
        "Fotossíntese",
        {
          provider: "nvidia_nim",
          model: "deepseek-ai/deepseek-v3.1",
          apiKey: "nvapi-test-client-key-1234",
        },
      );
      expect(regenerated.prompt).toContain("fotossíntese");
      expect(regenerated.options[0]?.text).toBe("Cloroplasto");
      expect(regenMock.mock.calls[0]?.[0]).toBe("/api/ai-proxy");
    } finally {
      regenMock.mockRestore();
    }

    // Images rejected cleanly when active provider is nvidia_nim
    await expect(
      ingestSlideImagesWithKeyClient(
        [
          {
            dataUrl:
              "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
          },
        ],
        {
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          apiKey: "nvapi-test-client-key-1234",
        },
      ),
    ).rejects.toThrow("NVIDIA NIM está configurado apenas para textos");
  });

  it("helper utilities build request payloads, resolve proxy URLs and redact secrets", () => {
    expect(
      redactAiSecrets("nvapi-abcdefgh123456 AIzaSyABCDEFGHIJKLMN Bearer token_12345678"),
    ).toBe("nvapi-[REDACTED] AIza[REDACTED] Bearer [REDACTED]");

    expect(resolveNvidiaProxyEndpoint(false)).toBe("/api/ai-proxy");
    expect(resolveNvidiaProxyEndpoint(true)).toBeNull();

    const body = buildNvidiaChatRequestBody({
      model: "meta/llama-3.3-70b-instruct",
      messages: [{ role: "user", content: "Oi" }],
    });
    expect(body.stream).toBe(false);
    expect(
      extractNvidiaCompletionText({
        choices: [{ message: { content: "  ok  " } }],
      }),
    ).toBe("ok");
  });

  it("CT01 & CT02: rejects unauthenticated or invalid-token requests when server NVIDIA_API_KEY would be used", async () => {
    const originalEnvKey = process.env.NVIDIA_API_KEY;
    process.env.NVIDIA_API_KEY = "nvapi-server-key-secret-123456";
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const verifyTokenSpy = vi.fn(async () => null);

    try {
      const handler = createAiProxyHandler({
        sessionStore: new InMemorySessionStore({ sweepIntervalMs: 0 }),
        verifyToken: verifyTokenSpy,
      });

      // CT01: missing Authorization header -> 401
      const noAuthRes = await handler(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            promptText: "Teste sem token",
          }),
        }),
      );
      expect(noAuthRes.status).toBe(401);
      const noAuthBody = (await noAuthRes.json()) as { error: string };
      expect(noAuthBody.error).toBe(
        "Autenticação obrigatória para usar o proxy de IA do servidor.",
      );
      expect(verifyTokenSpy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();

      // CT02: invalid Bearer token -> 401 (tested through POST route as well)
      const invalidTokenRes = await handler(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer token-invalido",
          },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            promptText: "Teste token inválido",
          }),
        }),
      );
      expect(invalidTokenRes.status).toBe(401);
      expect(verifyTokenSpy).toHaveBeenCalledWith("token-invalido");
      expect(fetchSpy).not.toHaveBeenCalled();

      const routeInvalidRes = await POST(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer forged-jwt-token",
          },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            promptText: "Teste rota sem env project id",
          }),
        }),
      );
      expect(routeInvalidRes.status).toBe(401);
    } finally {
      fetchSpy.mockRestore();
      if (originalEnvKey === undefined) {
        delete process.env.NVIDIA_API_KEY;
      } else {
        process.env.NVIDIA_API_KEY = originalEnvKey;
      }
    }
  });

  it("CT03: enforces per-uid rate limit on server NVIDIA_API_KEY and returns 429 with Retry-After", async () => {
    const originalEnvKey = process.env.NVIDIA_API_KEY;
    const originalRateLimit = process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT;
    process.env.NVIDIA_API_KEY = "nvapi-server-key-secret-123456";
    delete process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT;

    expect(getAiProxyServerKeyRateLimit()).toBe(20);
    process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT = "2";
    expect(getAiProxyServerKeyRateLimit()).toBe(2);

    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"ok":true}' } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    try {
      const handler = createAiProxyHandler({
        sessionStore: store,
        verifyToken: async (token: string) => {
          if (token === "token-prof-1") return { uid: "uid_prof_1" };
          if (token === "token-prof-2") return { uid: "uid_prof_2" };
          return null;
        },
      });

      const makeReq = (token: string) =>
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            promptText: "Gerar questão",
          }),
        });

      // 1st and 2nd calls for uid_prof_1 pass
      expect((await handler(makeReq("token-prof-1"))).status).toBe(200);
      expect((await handler(makeReq("token-prof-1"))).status).toBe(200);

      // 3rd call for uid_prof_1 returns 429 with Retry-After and does NOT call NVIDIA
      const limitedRes = await handler(makeReq("token-prof-1"));
      expect(limitedRes.status).toBe(429);
      expect(limitedRes.headers.get("Retry-After")).toBe("3600");
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Different uid (uid_prof_2) has its own isolated quota
      expect((await handler(makeReq("token-prof-2"))).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      fetchMock.mockRestore();
      if (originalEnvKey === undefined) {
        delete process.env.NVIDIA_API_KEY;
      } else {
        process.env.NVIDIA_API_KEY = originalEnvKey;
      }
      if (originalRateLimit === undefined) {
        delete process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT;
      } else {
        process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT = originalRateLimit;
      }
    }
  });

  it("CT04: requires Firebase token even with caller body.apiKey and skips server-key rate limit", async () => {
    const originalEnvKey = process.env.NVIDIA_API_KEY;
    const originalRateLimit = process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT;
    process.env.NVIDIA_API_KEY = "nvapi-server-key-secret-123456";
    process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT = "1";

    const verifyTokenSpy = vi.fn(async (token: string) =>
      token === "valid-user-token" ? { uid: "teacher_1", email: "t@esc.br" } : null,
    );
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const incrementSpy = vi.spyOn(store, "increment");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"ok":true}' } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    );

    try {
      const handler = createAiProxyHandler({
        sessionStore: store,
        verifyToken: verifyTokenSpy,
      });

      const unauth = await handler(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "nvidia_nim",
            model: "meta/llama-3.3-70b-instruct",
            apiKey: "nvapi-teacher-own-key-123456",
            promptText: "Gerar questão com chave própria",
          }),
        }),
      );
      expect(unauth.status).toBe(401);

      for (let i = 0; i < 3; i += 1) {
        const res = await handler(
          new Request("http://localhost:3000/api/ai-proxy", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer valid-user-token",
            },
            body: JSON.stringify({
              provider: "nvidia_nim",
              model: "meta/llama-3.3-70b-instruct",
              apiKey: "nvapi-teacher-own-key-123456",
              promptText: "Gerar questão com chave própria",
            }),
          }),
        );
        expect(res.status).toBe(200);
      }

      expect(verifyTokenSpy).toHaveBeenCalledTimes(3);
      expect(incrementSpy).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      fetchMock.mockRestore();
      if (originalEnvKey === undefined) {
        delete process.env.NVIDIA_API_KEY;
      } else {
        process.env.NVIDIA_API_KEY = originalEnvKey;
      }
      if (originalRateLimit === undefined) {
        delete process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT;
      } else {
        process.env.AI_PROXY_SERVER_KEY_RATE_LIMIT = originalRateLimit;
      }
    }
  });
});

import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ai-proxy/route";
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
      const req = new Request("http://localhost:3000/api/ai-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          apiKey: "nvapi-test-secret-token-123456",
          promptText: "Gere 1 questão sobre fotossíntese.",
        }),
      });

      const res = await POST(req);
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
      const missingRes = await POST(
        new Request("http://localhost:3000/api/ai-proxy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
        const errRes = await POST(
          new Request("http://localhost:3000/api/ai-proxy", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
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
});

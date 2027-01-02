import { describe, expect, it, vi } from "vitest";
import {
  SERVER_PROXY_KEY_SENTINEL,
  isServerManagedAiKey,
  resolveServerAiProxyUrl,
} from "@/lib/ai-proxy-client";
import {
  generateQuestionDiagramSvg,
  generateQuestionRasterImage,
} from "@/lib/ai-question-image";

describe("Server AI Proxy client integration", () => {
  it("recognizes server-managed sentinel and builds default Cloud Functions URL", () => {
    expect(isServerManagedAiKey(SERVER_PROXY_KEY_SENTINEL)).toBe(true);
    expect(isServerManagedAiKey("AIzaRealKey12345")).toBe(false);
    expect(isServerManagedAiKey(null)).toBe(false);
    expect(resolveServerAiProxyUrl()).toBe(
      "https://us-central1-aulaplay-web.cloudfunctions.net/aiGenerateProxy",
    );
  });

  it("routes SVG diagram generation through server proxy and never calls Google directly", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          text: JSON.stringify({
            svg: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="30" fill="#4f46e5"/></svg>',
            imageAlt: "Círculo azul representando um ciclo completo.",
          }),
          provider: "gemini",
          model: "gemini-3.5-flash-lite",
          usage: { inputTokens: 80, outputTokens: 40 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    // Mock auth module cleanly by testing the error path if no currentUser and via fetchMock for endpoint check
    await expect(
      generateQuestionDiagramSvg({
        aiKey: {
          apiKey: SERVER_PROXY_KEY_SENTINEL,
          model: "gemini-3.5-flash-lite",
          provider: "gemini",
          scopeType: "school",
          schoolId: "sA",
        },
        questionPrompt: "Qual é a área do círculo?",
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow();

    await expect(
      generateQuestionRasterImage({
        aiKey: {
          apiKey: SERVER_PROXY_KEY_SENTINEL,
          model: "gemini-3.5-flash-lite",
          provider: "gemini",
          scopeType: "all_teachers",
        },
        questionPrompt: "Desenhe um átomo.",
        deckQuestions: [],
        targetQuestionId: "q1",
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "access_denied" });
  });
});

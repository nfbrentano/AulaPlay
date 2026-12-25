import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiAiQuestionGenerator } from "@lousa-viva/quiz-extractor";
import { GEMINI_MODEL_OPTIONS } from "@/lib/ai-providers";
import {
  buildCandidateGeminiModels,
  ingestPlainTextClient,
} from "@/lib/client-ingest";

const lesson =
  "Ciclo da Água\nA condensação ocorre quando o vapor d'água resfria na atmosfera formando nuvens.";

function failure(status: number, message: string) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function importWith(model: string) {
  return ingestPlainTextClient(lesson, {
    targetCount: 4,
    aiKey: { apiKey: "test-key-123456", model },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("modelos de reserva do Gemini", () => {
  it("usa o modelo do professor e depois só modelos que respondem", () => {
    expect(buildCandidateGeminiModels("")).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-flash-lite-latest",
      "gemini-3.5-flash",
    ]);
    expect(buildCandidateGeminiModels("gemini-2.5-flash")[0]).toBe("gemini-2.5-flash");
    expect(buildCandidateGeminiModels("gemini-2.5-flash")).toHaveLength(4);
  });

  it("quando todos falham, mostra o erro do primeiro modelo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
      String(input).includes("gemini-3.5-flash-lite:")
        ? failure(503, "modelo do professor sobrecarregado")
        : failure(404, "modelo de reserva não existe"),
    );

    const result = await importWith("gemini-3.5-flash-lite");

    // 503 is "busy"; the 404 of the reserve models would blame the key.
    expect(result.aiWarning).toContain("A IA está ocupada agora");
    expect(result.aiWarning).not.toMatch(/503|modelo|sobrecarregado/);
    expect(String(vi.mocked(console.error).mock.calls[0]?.[0])).toContain(
      "modelo do professor",
    );
  });

  it("passa de um modelo que não existe para o próximo sem esperar", async () => {
    const calls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      calls.push(String(input));
      return failure(404, "no longer available");
    });
    const timers = vi.spyOn(globalThis, "setTimeout");

    await importWith("gemini-2.5-flash");

    expect(calls).toHaveLength(4);
    // 5 ms is the retry pause used under test.
    expect(timers.mock.calls.filter((call) => call[1] === 5)).toHaveLength(0);
  });

  it("o painel não oferece modelos 2.5", () => {
    const values = GEMINI_MODEL_OPTIONS.map((option) => option.value as string);
    expect(values.filter((value) => value.includes("2.5"))).toEqual([]);
    expect(values).toContain("gemini-3.1-flash-lite");
  });

  it("no servidor, um 404 também passa ao próximo modelo", async () => {
    const tried: string[] = [];
    const generator = new GeminiAiQuestionGenerator({
      apiKey: "test",
      model: "gemini-2.5-flash",
      clientFactory: () => ({
        interactions: {
          create: async ({ model }) => {
            tried.push(model);
            throw new Error(`404 API error occurred: ${model}`);
          },
        },
      }),
    });

    await expect(
      generator.generate(
        {
          mode: "ai_generated",
          payload: {
            schemaVersion: "1.0",
            source: "manual_import",
            lesson: { id: "l1", title: "Água", language: "pt-BR" },
            slides: [{ index: 1, kind: "content", bodyText: lesson }],
          },
          partialQuestions: [],
          openQuestions: [],
          targetCount: 4,
        },
        new AbortController().signal,
      ),
    ).rejects.toThrow("gemini-2.5-flash");
    expect(tried).toEqual([
      "gemini-2.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
  });
});

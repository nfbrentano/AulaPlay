import { describe, expect, it, vi } from "vitest";
import {
  GeminiAiQuestionGenerator,
  validateAiQuestions,
  type AiGenerationRequest,
  type InteractionsClientLike,
} from "../index.js";
import { fixtureExpository12 } from "./fixtures.js";

describe("Layer 3 AI validation & @google/genai client contract", () => {
  const baseRequest: AiGenerationRequest = {
    mode: "ai_generated",
    payload: fixtureExpository12,
    partialQuestions: [],
    openQuestions: [],
    targetCount: 6,
  };

  it("rejects forbidden generic options and oversized prompts/options (RNF03)", () => {
    expect(() =>
      validateAiQuestions(
        {
          questions: [
            {
              type: "multiple_choice",
              prompt: "Pergunta válida?",
              options: [
                { id: "A", text: "Opção 1" },
                { id: "B", text: "Opção 2" },
                { id: "C", text: "Opção 3" },
                { id: "D", text: "Todas as anteriores" },
              ],
              correctOptionId: "A",
            },
          ],
        },
        fixtureExpository12,
        baseRequest,
      ),
    ).toThrow(/Forbidden generic option/);

    expect(() =>
      validateAiQuestions(
        {
          questions: [
            {
              type: "multiple_choice",
              prompt: "x".repeat(181),
              options: [
                { id: "A", text: "Opção 1" },
                { id: "B", text: "Opção 2" },
              ],
              correctOptionId: "A",
            },
          ],
        },
        fixtureExpository12,
        baseRequest,
      ),
    ).toThrow(/prompt out of bounds/);

    expect(() =>
      validateAiQuestions(
        {
          questions: [
            {
              type: "multiple_choice",
              prompt: "Pergunta curta?",
              options: [
                { id: "A", text: "y".repeat(91) },
                { id: "B", text: "Opção 2" },
              ],
              correctOptionId: "A",
            },
          ],
        },
        fixtureExpository12,
        baseRequest,
      ),
    ).toThrow(/option text out of bounds/);
  });

  it("calls interactions.create with temperature 0.2, store=false, JSON schema and AbortSignal", async () => {
    const createSpy = vi.fn<InteractionsClientLike["interactions"]["create"]>(
      async () => ({
        output_text: JSON.stringify({
          questions: [
            {
              type: "multiple_choice",
              prompt: "Qual é o órgão central do sistema circulatório?",
              options: [
                { id: "A", text: "Coração" },
                { id: "B", text: "Pulmão" },
                { id: "C", text: "Fígado" },
                { id: "D", text: "Estômago" },
              ],
              correctOptionId: "A",
            },
          ],
        }),
      }),
    );

    const generator = new GeminiAiQuestionGenerator({
      apiKey: "fake-api-key",
      model: "gemini-3.5-flash-lite",
      timeoutMs: 8000,
      clientFactory: () => ({
        interactions: { create: createSpy },
      }),
    });

    const controller = new AbortController();
    const result = await generator.generate(baseRequest, controller.signal);

    expect(result).toHaveProperty("questions");
    expect(createSpy).toHaveBeenCalledTimes(1);
    const [params, requestOptions] = createSpy.mock.calls[0]!;
    expect(params.model).toBe("gemini-3.5-flash-lite");
    expect(params.store).toBe(false);
    expect(params.generation_config?.temperature).toBe(0.2);
    expect(params.response_format?.mime_type).toBe("application/json");
    expect(requestOptions?.signal).toBe(controller.signal);
    expect(requestOptions?.timeoutMs).toBe(8000);
  });

  it("clamps oversized live Gemini prompts (>180) and options (>90) instead of discarding the deck", async () => {
    const generator = new GeminiAiQuestionGenerator({
      apiKey: "fake-api-key",
      clientFactory: () => ({
        interactions: {
          create: async () => ({
            output_text: JSON.stringify({
              questions: [
                {
                  type: "multiple_choice",
                  prompt: `${"Contexto histórico detalhado sobre a Revolução Francesa ".repeat(4)}Qual foi o marco inicial?`,
                  options: [
                    { id: "A", text: `${"A Queda da Bastilha simbolizou o fim do absolutismo monárquico na França em julho de 1789 com ampla participação popular"}` },
                    { id: "B", text: "Congresso de Viena" },
                    { id: "C", text: " Guerra dos Cem Anos" },
                    { id: "D", text: "Revolução Gloriosa" },
                  ],
                  correctOptionId: "A",
                },
              ],
            }),
          }),
        },
      }),
    });

    const normalized = await generator.generate(
      baseRequest,
      new AbortController().signal,
    );
    const validated = validateAiQuestions(
      normalized,
      fixtureExpository12,
      baseRequest,
    );
    expect(validated).toHaveLength(1);
    expect(validated[0]!.prompt.length).toBeLessThanOrEqual(180);
    expect(validated[0]!.options[0]!.text.length).toBeLessThanOrEqual(90);
  });

  it("retries with fallback model when primary model fails with 503 UNAVAILABLE", async () => {
    const modelsTried: string[] = [];
    const createSpy = vi.fn<InteractionsClientLike["interactions"]["create"]>(
      async (params) => {
        modelsTried.push(params.model);
        if (modelsTried.length === 1) {
          throw new Error("503 UNAVAILABLE: This model is currently experiencing high demand.");
        }
        return {
          output_text: JSON.stringify({
            questions: [
              {
                type: "multiple_choice",
                prompt: "Qual é a função do coração?",
                options: [
                  { id: "A", text: "Bombear sangue" },
                  { id: "B", text: "Produzir insulina" },
                  { id: "C", text: "Digerir amido" },
                  { id: "D", text: "Filtrar urina" },
                ],
                correctOptionId: "A",
              },
            ],
          }),
        };
      },
    );

    const generator = new GeminiAiQuestionGenerator({
      apiKey: "fake-api-key",
      model: "gemini-3.5-flash-lite",
      clientFactory: () => ({
        interactions: { create: createSpy },
      }),
    });

    const result = (await generator.generate(
      baseRequest,
      new AbortController().signal,
    )) as { questions: unknown[] };

    expect(modelsTried).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    expect(result.questions).toHaveLength(1);
  });
});

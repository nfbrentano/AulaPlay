import { performance } from "node:perf_hooks";
import { describe, expect, it, vi } from "vitest";
import { GameDeckSchema, InMemorySessionStore } from "@lousa-viva/contracts";
import {
  QuizExtractionError,
  QuizExtractor,
  type AiGenerationRequest,
  type AiQuestionGenerator,
} from "../index.js";
import {
  extractableFixtures,
  fixtureEmptyCover,
  fixtureExpository12,
  fixtureInterleavedAnswerKeys,
  fixtureOpenQuestions3,
  fixturePartial2NoKeys,
  fixtureSlides17To22Consolidated,
  fixtureStructured5,
  fixtureTrueFalseMix,
} from "./fixtures.js";

function createMockAiGenerator(): {
  generator: AiQuestionGenerator;
  spy: ReturnType<typeof vi.fn>;
} {
  const spy = vi.fn(async (request: AiGenerationRequest) => {
    if (request.mode === "ai_assisted") {
      const items = [
        ...request.partialQuestions.map((pq) => ({
          sourceSlideIndex: pq.sourceSlideIndex,
          type: pq.type,
          prompt: pq.prompt,
          options: pq.options,
          correctOptionId: "A",
          explanation: "Gabarito completado via revisão assistida.",
          bnccCode: pq.bnccCode,
        })),
        ...request.openQuestions.map((oq, idx) => ({
          sourceSlideIndex: oq.sourceSlideIndex,
          type: "multiple_choice",
          prompt: oq.prompt.slice(0, 175),
          options: [
            { id: "A", text: `Alternativa correta sobre questão ${idx + 1}` },
            { id: "B", text: `Distrator plausível A (${idx + 1})` },
            { id: "C", text: `Distrator plausível B (${idx + 1})` },
            { id: "D", text: `Distrator plausível C (${idx + 1})` },
          ],
          correctOptionId: "A",
          explanation: "Explicação objetiva alinhada ao conteúdo dos slides.",
          bnccCode: oq.bnccCode,
        })),
      ];
      return { questions: items };
    }

    const generated = Array.from({ length: request.targetCount }, (_, idx) => ({
      sourceSlideIndex: idx + 2,
      type: "multiple_choice",
      prompt: `Sobre ${request.payload.lesson.title}, qual afirmação está correta no tópico ${idx + 1}?`,
      options: [
        { id: "A", text: `Descrição fiel ao conteúdo ${idx + 1}` },
        { id: "B", text: `Conceito incorreto B${idx + 1}` },
        { id: "C", text: `Conceito incorreto C${idx + 1}` },
        { id: "D", text: `Conceito incorreto D${idx + 1}` },
      ],
      correctOptionId: "A",
      explanation: `Conforme apresentado no slide ${idx + 2}.`,
      bnccCode: request.payload.lesson.bnccCodes?.[0],
    }));
    return { questions: generated };
  });

  return {
    generator: { generate: spy },
    spy,
  };
}

describe("QuizExtractor 3-layer pipeline", () => {
  it("CT01: returns cached GameDeck by contentHash in < 50ms without calling parser or LLM again", async () => {
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const getSpy = vi.spyOn(store, "get");
    const setSpy = vi.spyOn(store, "set");
    const { generator, spy: aiSpy } = createMockAiGenerator();

    try {
      const extractor = new QuizExtractor({
        sessionStore: store,
        aiGenerator: generator,
      });

      const first = await extractor.extract(fixtureSlides17To22Consolidated);
      expect(first.questions).toHaveLength(5);
      expect(setSpy).toHaveBeenCalledTimes(1);

      const t0 = performance.now();
      const second = await extractor.extract(fixtureSlides17To22Consolidated);
      const elapsedMs = performance.now() - t0;

      expect(second).toEqual(first);
      expect(elapsedMs).toBeLessThan(50);
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(setSpy).toHaveBeenCalledTimes(1);
      expect(aiSpy).not.toHaveBeenCalled();
    } finally {
      store.dispose();
    }
  });

  it("CT02: extracts Layer 1 structuredQuiz with high confidence and 0 AI calls", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const deck = await extractor.extract(fixtureStructured5);

    expect(deck.metadata.extractionMode).toBe("deterministic");
    expect(deck.questions).toHaveLength(5);
    expect(deck.questions.every((q) => q.confidence === "high")).toBe(true);
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("CT03: extracts Layer 2 slides 17–21 with consolidated answer key in slide 22, image and BNCC", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const t0 = performance.now();
    const deck = await extractor.extract(fixtureSlides17To22Consolidated);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(50);
    expect(deck.metadata.extractionMode).toBe("deterministic");
    expect(deck.questions).toHaveLength(5);
    expect(deck.questions.map((q) => q.correctOptionId)).toEqual([
      "B",
      "D",
      "A",
      "C",
      "B",
    ]);
    expect(deck.questions[1]?.imageUrl).toBe(
      "/api/media-proxy?url=https%3A%2F%2Fcdn.e-stacy.com.br%2Fsolar.png&sig=abc",
    );
    expect(deck.questions[0]?.bnccCode).toBe("EF06CI05");
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("CT04: pairs interleaved answer key slides (a. b. c. d. + explanation)", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const deck = await extractor.extract(fixtureInterleavedAnswerKeys);

    expect(deck.metadata.extractionMode).toBe("deterministic");
    expect(deck.questions).toHaveLength(3);
    expect(deck.questions[0]?.correctOptionId).toBe("C");
    expect(deck.questions[0]?.explanation).toContain(
      "A fotossíntese ocorre nos cloroplastos",
    );
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("CT05: extracts Verdadeiro ou Falso as true_false with A/B options", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const deck = await extractor.extract(fixtureTrueFalseMix);

    expect(deck.questions).toHaveLength(3);
    expect(deck.questions[0]?.type).toBe("true_false");
    expect(deck.questions[0]?.options).toEqual([
      { id: "A", text: "Verdadeiro" },
      { id: "B", text: "Falso" },
    ]);
    expect(deck.questions[0]?.correctOptionId).toBe("B");
    expect(deck.questions[1]?.correctOptionId).toBe("A");
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("CT06: invokes Layer 3 in ai_assisted mode for open questions", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const deck = await extractor.extract(fixtureOpenQuestions3);

    expect(aiSpy).toHaveBeenCalledTimes(1);
    expect(deck.metadata.extractionMode).toBe("ai_assisted");
    expect(deck.questions).toHaveLength(3);
    expect(deck.questions.every((q) => q.type === "multiple_choice")).toBe(true);
    expect(deck.questions.every((q) => q.confidence === "needs_review")).toBe(
      true,
    );
    expect(deck.questions[0]?.prompt).toContain("aquecimento global");
    expect(() => GameDeckSchema.parse(deck)).not.toThrow();
  });

  it("CT07: invokes Layer 3 in ai_generated mode for 12 expository slides", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    const deck = await extractor.extract(fixtureExpository12);

    expect(aiSpy).toHaveBeenCalledTimes(1);
    expect(deck.metadata.extractionMode).toBe("ai_generated");
    expect(deck.questions).toHaveLength(6);
    for (const q of deck.questions) {
      expect(q.confidence).toBe("needs_review");
      expect(q.prompt.length).toBeLessThanOrEqual(180);
      for (const opt of q.options) {
        expect(opt.text.length).toBeLessThanOrEqual(90);
        expect(opt.text.toLowerCase()).not.toContain("todas as anteriores");
        expect(opt.text.toLowerCase()).not.toContain("nenhuma das anteriores");
      }
    }
  });

  it("CT08: degrades gracefully on timeout/500 when partial questions exist, or throws 503 when 0 exist", async () => {
    const slowGenerator: AiQuestionGenerator = {
      generate: (_req, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    };

    const extractorWithTimeout = new QuizExtractor({
      aiGenerator: slowGenerator,
      aiTimeoutMs: 40,
    });

    // (a) 2 partial questions from Layer 2 -> graceful fallback with needs_review
    const degradedDeck = await extractorWithTimeout.extract(
      fixturePartial2NoKeys,
    );
    expect(degradedDeck.questions).toHaveLength(2);
    expect(
      degradedDeck.questions.every((q) => q.confidence === "needs_review"),
    ).toBe(true);

    // (b) 0 partial/complete questions + failing AI -> 503 AI_EXTRACTION_UNAVAILABLE
    const failingGenerator: AiQuestionGenerator = {
      generate: async () => {
        throw new Error("Gemini API 500 Internal Error");
      },
    };
    const extractorWithError = new QuizExtractor({
      aiGenerator: failingGenerator,
    });

    await expect(
      extractorWithError.extract(fixtureExpository12),
    ).rejects.toMatchObject({
      name: "QuizExtractionError",
      code: "AI_EXTRACTION_UNAVAILABLE",
      httpStatus: 503,
    } satisfies Partial<QuizExtractionError>);
  });

  it("CT09: rejects empty cover slide with NO_EXTRACTABLE_CONTENT (422) and 0 AI calls", async () => {
    const { generator, spy: aiSpy } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    await expect(extractor.extract(fixtureEmptyCover)).rejects.toMatchObject({
      name: "QuizExtractionError",
      code: "NO_EXTRACTABLE_CONTENT",
      httpStatus: 422,
    } satisfies Partial<QuizExtractionError>);
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it("achieves >= 90% automatic conversion across 14 varied extractable lesson fixtures", async () => {
    const { generator } = createMockAiGenerator();
    const extractor = new QuizExtractor({ aiGenerator: generator });

    let succeeded = 0;
    for (const fixture of extractableFixtures) {
      const deck = await extractor.extract(fixture);
      if (deck.questions.length >= 2) {
        succeeded += 1;
      }
    }
    const conversionRate = succeeded / extractableFixtures.length;
    expect(conversionRate).toBeGreaterThanOrEqual(0.9);
  });

  it("generates local needs_review questions for expository/open E-Stacy lessons when GEMINI_API_KEY is empty", async () => {
    const extractorNoKey = new QuizExtractor({ apiKey: "" });

    const expositoryDeck = await extractorNoKey.extract(fixtureExpository12);
    expect(expositoryDeck.questions.length).toBeGreaterThanOrEqual(4);
    expect(
      expositoryDeck.questions.every((q) => q.confidence === "needs_review"),
    ).toBe(true);

    const openDeck = await extractorNoKey.extract(fixtureOpenQuestions3);
    expect(openDeck.questions).toHaveLength(3);
    expect(openDeck.questions[0]?.prompt).toContain("aquecimento global");

    // Also handles 'Respostas' consolidated key with option text, en-dash options, and trailing inline key
    const realStacyVariations = await extractorNoKey.extract({
      schemaVersion: "1.0",
      source: "bookmarklet",
      lesson: { id: "stacy_real", title: "Revolução Francesa", language: "pt-BR" },
      slides: [
        {
          index: 1,
          bodyText:
            "Questão 1: Qual evento iniciou a Revolução?\nA – Congresso de Viena\nB – Queda da Bastilha\nC – Era Napoleônica\nD – Tratado de Versalhes Gabarito: B",
        },
        {
          index: 2,
          bodyText:
            "Questão 2: Em que ano caiu a Bastilha?\nA) 1776\nB) 1789\nC) 1804\nD) 1815",
        },
        {
          index: 3,
          bodyText:
            "Questão 3: Qual documento proclamou direitos civis?\nA) Magna Carta\nB) Declaração dos Direitos do Homem\nC) Código de Hamurabi\nD) Tratado de Tordesilhas",
        },
        {
          index: 4,
          bodyText:
            "Respostas das Atividades\n2. B) 1789\n3. B) Declaração dos Direitos do Homem",
        },
      ],
    });
    expect(realStacyVariations.metadata.extractionMode).toBe("deterministic");
    expect(realStacyVariations.questions).toHaveLength(3);
    expect(realStacyVariations.questions[0]?.options[3]?.text).toBe(
      "Tratado de Versalhes",
    );
    expect(realStacyVariations.questions.map((q) => q.correctOptionId)).toEqual([
      "B",
      "B",
      "B",
    ]);
  });

  it("CT04 (UX): respects per-call targetCount (clamped 1..50) and isolates cache entries by targetCount", async () => {
    const requestedCounts: number[] = [];
    const store = new InMemorySessionStore({ sweepIntervalMs: 0 });
    const extractor = new QuizExtractor({
      sessionStore: store,
      aiGenerator: {
        async generate(request) {
          requestedCounts.push(request.targetCount);
          return {
            questions: Array.from({ length: request.targetCount }, (_, idx) => ({
              sourceSlideIndex: 1,
              type: "multiple_choice",
              prompt: `Pergunta #${idx + 1} sobre energia renovável?`,
              options: [
                { id: "A", text: "Solar e eólica" },
                { id: "B", text: "Carvão mineral" },
                { id: "C", text: "Petróleo bruto" },
                { id: "D", text: "Gás natural fóssil" },
              ],
              correctOptionId: "A",
            })),
          };
        },
      },
    });

    const deck4 = await extractor.extract(fixtureExpository12, {
      targetCount: 4,
    });
    expect(deck4.questions).toHaveLength(4);

    const deck15 = await extractor.extract(fixtureExpository12, {
      targetCount: 15,
    });
    expect(deck15.questions).toHaveLength(15);

    const deck50 = await extractor.extract(fixtureExpository12, {
      targetCount: 60, // clamped to 50
    });
    expect(deck50.questions).toHaveLength(50);

    // Repeating targetCount: 4 hits cache without invoking AI again
    const deck4Cached = await extractor.extract(fixtureExpository12, {
      targetCount: 4,
    });
    expect(deck4Cached.questions).toHaveLength(4);
    expect(requestedCounts).toEqual([4, 15, 50]);
  });

  it("valida quantidade personalizada de perguntas (1..50)", async () => {
    const { parseCustomAiTargetCount } = await import("../types.js");
    expect(parseCustomAiTargetCount("1")).toBe(1);
    expect(parseCustomAiTargetCount(" 15 ")).toBe(15);
    expect(parseCustomAiTargetCount("50")).toBe(50);
    expect(parseCustomAiTargetCount("")).toBeNull();
    expect(parseCustomAiTargetCount("0")).toBeNull();
    expect(parseCustomAiTargetCount("51")).toBeNull();
    expect(parseCustomAiTargetCount("3.5")).toBeNull();
    expect(parseCustomAiTargetCount("-5")).toBeNull();
    expect(parseCustomAiTargetCount("abc")).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import {
  GeminiAiQuestionGenerator,
  GeminiMultimodalSlideExtractor,
  QuizExtractor,
  type AiGenerationRequest,
  type InteractionsClientLike,
} from "@lousa-viva/quiz-extractor";
import { createDocumentIngestHandler } from "@/lib/document-ingest";
import { gradeCalibration, GRADE_LEVELS } from "@/lib/grade-levels";
import { ingestCanonicalPayload } from "@/lib/ingest-service";
import { createVisionIngestHandler } from "@/lib/vision-ingest";

const firstYear = GRADE_LEVELS[0]!;

function lesson(extra: Record<string, unknown> = {}) {
  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: { id: "lesson_plants", title: "Plantas", grade: "9º Ano EF" },
    slides: [
      {
        index: 1,
        kind: "content",
        title: "Fotossíntese",
        bodyText:
          "As plantas usam a luz do sol, água e gás carbônico para produzir alimento e liberar oxigênio.",
      },
    ],
    ...extra,
  };
}

function aiQuestion(correctOptionId: "A" | "D") {
  return {
    sourceSlideIndex: 1,
    type: "multiple_choice",
    prompt: "De onde vem a luz que a planta usa?",
    options: [
      { id: "A", text: "Do sol" },
      { id: "B", text: "Da lua" },
      { id: "C", text: "Da terra" },
      { id: "D", text: "Da chuva" },
    ],
    correctOptionId,
  };
}

function setup(correctOptionId: "A" | "D" = "A") {
  const requests: AiGenerationRequest[] = [];
  const sessionStore = new InMemorySessionStore({ sweepIntervalMs: 0 });
  const quizExtractor = new QuizExtractor({
    sessionStore,
    aiGenerator: {
      generate: async (request) => {
        requests.push(request);
        return { questions: [aiQuestion(correctOptionId)] };
      },
    },
  });
  return { requests, sessionStore, quizExtractor };
}

describe("ano de ensino na importação pelo servidor", () => {
  it("envia só as regras do ano escolhido e aplica tempo e alternativas", async () => {
    const { requests, ...deps } = setup("D");
    const result = await ingestCanonicalPayload(lesson(), {
      ...deps,
      grade: firstYear.value,
    });

    expect(requests[0]!.grade?.instructions).toContain("1º ano");
    expect(requests[0]!.grade?.instructions).not.toContain("9º ano");
    expect(result.gameDeck.metadata.grade).toBe("1º Ano EF");
    expect(result.warning).toBeUndefined();
    const [question] = result.gameDeck.questions;
    expect(question!.timeLimitSeconds).toBe(60);
    expect(question!.options.map((o) => o.id)).toEqual(["A", "B", "C"]);
    expect(
      question!.options.find((o) => o.id === question!.correctOptionId)?.text,
    ).toBe("Da chuva");
  });

  it("sem ano escolhido, não muda o pedido nem o resultado", async () => {
    const { requests, ...deps } = setup();
    const result = await ingestCanonicalPayload(lesson(), deps);

    expect(requests[0]!.grade).toBeUndefined();
    expect(result.gameDeck.metadata.grade).toBe("9º Ano EF");
    expect(result.gameDeck.questions[0]!.options).toHaveLength(4);
    expect(result.gameDeck.questions[0]!.timeLimitSeconds).toBe(30);
  });

  it("não reaproveita do cache um baralho gerado sem as regras do ano", async () => {
    const { requests, ...deps } = setup();
    await ingestCanonicalPayload(lesson(), deps);
    await ingestCanonicalPayload(lesson(), { ...deps, grade: "9º Ano EF" });

    expect(requests).toHaveLength(2);
    expect(requests[1]!.grade?.instructions).toContain("9º ano");
  });

  it("avisa quando as perguntas vieram do próprio material", async () => {
    const { requests, ...deps } = setup();
    const quizSlide = (index: number) => ({
      index,
      kind: "quiz",
      title: `Questão ${index}`,
      bodyText: `Pergunta pronta ${index}?`,
      structuredQuiz: {
        question: `Pergunta pronta ${index}?`,
        options: ["Sol", "Lua", "Terra", "Chuva"],
        correctIndex: 0,
      },
    });
    const result = await ingestCanonicalPayload(
      lesson({ slides: [quizSlide(1), quizSlide(2), quizSlide(3)] }),
      { ...deps, grade: firstYear.value },
    );

    expect(requests).toHaveLength(0);
    expect(result.warning).toContain("não foram adaptadas ao nível 1º Ano EF");
    expect(result.gameDeck.questions[0]!.options).toHaveLength(4);
    expect(result.gameDeck.questions[0]!.timeLimitSeconds).toBe(60);
  });

  it("a rota de documento recebe o ano no corpo da requisição", async () => {
    const { requests, sessionStore, quizExtractor } = setup();
    const handler = createDocumentIngestHandler({ sessionStore, quizExtractor });
    const response = await handler(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.9.9.1",
        },
        body: JSON.stringify({
          title: "Plantas",
          grade: firstYear.value,
          text: "Slide 1: Fotossíntese\nAs plantas usam luz, água e gás carbônico para produzir alimento e liberar oxigênio.",
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(requests[0]!.grade?.optionCount).toBe(3);
  });

  it("a rota de imagens leva o ano ao modelo que lê os slides", async () => {
    const extract = vi.fn().mockResolvedValue({
      payload: lesson(),
      preGeneratedQuestions: [],
    });
    const { sessionStore, quizExtractor } = setup();
    const handler = createVisionIngestHandler({
      sessionStore,
      quizExtractor,
      multimodalExtractor: { hasApiKey: () => true, extract },
    });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");
    const response = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.9.9.2",
        },
        body: JSON.stringify({
          grade: firstYear.value,
          images: [{ dataUrl: `data:image/jpeg;base64,${jpeg}` }],
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(extract.mock.calls[0]![0].grade).toEqual(gradeCalibration(firstYear));
  });

  it("os textos enviados ao Gemini citam o ano e o número de alternativas", async () => {
    const sent: string[] = [];
    const clientFactory = (): InteractionsClientLike => ({
      interactions: {
        create: async ({ input }) => {
          sent.push(typeof input === "string" ? input : JSON.stringify(input[0]));
          return {
            output_text: JSON.stringify({
              hasReadableContent: true,
              slides: [{ index: 1, bodyText: "Fotossíntese" }],
              questions: [aiQuestion("A")],
            }),
          };
        },
      },
    });
    const grade = gradeCalibration(firstYear);

    await new QuizExtractor({
      aiGenerator: new GeminiAiQuestionGenerator({ apiKey: "test", clientFactory }),
    }).extract(lesson() as never, { grade });
    await new GeminiMultimodalSlideExtractor({ apiKey: "test", clientFactory }).extract({
      kind: "images",
      images: [{ dataBase64: "AAAA", mimeType: "image/jpeg" }],
      grade,
    });

    expect(sent).toHaveLength(2);
    for (const text of sent) {
      expect(text).toContain("NÍVEL DE ENSINO: 1º ano");
      expect(text).toContain("A, B, C");
      expect(text).not.toContain("A, B, C, D");
    }
  });
});

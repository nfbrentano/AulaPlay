import type { GameDeck, GameQuestion } from "@lousa-viva/contracts/schemas";
import { describe, expect, it } from "vitest";
import { buildTranslatedDeckCopy } from "@/lib/client-ingest";
import {
  buildGameDeckFromMatchState,
  exportGameDeckToJson,
  parseImportedGameDeckJson,
} from "@/lib/deck-portability";
import { createInitialMatchState } from "@/lib/game-engine";
import {
  countHiddenImages,
  getHiddenImageQuestions,
  getPublishIssues,
  serializeDeckForLibrary,
} from "@/lib/library-publication";

const question = (patch: Partial<GameQuestion> = {}): GameQuestion => ({
  id: "q1",
  type: "multiple_choice",
  prompt: "Quanto é 2 + 2?",
  options: [
    { id: "A", text: "4" },
    { id: "B", text: "5" },
  ],
  correctOptionId: "A",
  timeLimitSeconds: 30,
  points: 1000,
  confidence: "high",
  ...patch,
});

const author = { uid: "t1", name: "Ana" };

const deck = (patch: Partial<GameDeck> = {}): GameDeck => ({
  deckId: "d1",
  lessonId: "l1",
  contentHash: "h1",
  title: "Soma",
  metadata: { bnccCodes: [], extractionMode: "deterministic" },
  questions: [question()],
  createdAt: "2026-12-25T12:00:00.000Z",
  originalAuthor: author,
  ...patch,
});

describe("autor original", () => {
  it("continua depois de abrir no lobby, salvar e salvar como cópia", () => {
    const state = createInitialMatchState({
      sessionId: "s1",
      gameDeck: deck(),
      source: "manual_import",
      createdAt: "2026-12-25T12:00:00.000Z",
      expiresAt: "2026-12-26T12:00:00.000Z",
    });
    expect(buildGameDeckFromMatchState(state).originalAuthor).toEqual(author);
    expect(
      buildGameDeckFromMatchState(state, { asCopy: true }).originalAuthor,
    ).toEqual(author);
  });

  it("continua depois de exportar, importar e traduzir", () => {
    const imported = parseImportedGameDeckJson(
      JSON.parse(exportGameDeckToJson(deck())),
    );
    expect(imported.ok && imported.gameDeck.originalAuthor).toEqual(author);
    expect(buildTranslatedDeckCopy(deck(), "en").originalAuthor).toEqual(author);
  });

  it("não vai dentro do conteúdo publicado", () => {
    expect(serializeDeckForLibrary(deck())).not.toContain("originalAuthor");
  });
});

describe("jogo publicável", () => {
  it("aceita um jogo completo", () => {
    expect(getPublishIssues(deck())).toEqual([]);
  });

  it.each([
    ["missing_prompt", { prompt: " " }],
    ["missing_prompt", { prompt: "Pergunta sem título" }],
    ["missing_prompt", { prompt: "Nova pergunta da aula" }],
    ["empty_option", { options: [{ id: "A", text: "4" }, { id: "B", text: "Opção B" }] }],
    ["empty_option", { options: [{ id: "A", text: "4" }, { id: "B", text: "Alternativa B" }] }],
    ["missing_answer", { correctOptionId: "D" }],
  ] as const)("recusa %s", (reason, patch) => {
    const issues = getPublishIssues(
      deck({ questions: [question(), question(patch as Partial<GameQuestion>)] }),
    );
    expect(issues).toEqual([{ reason, questionNumber: 2 }]);
  });

  it("não duplica aviso quando a pergunta tem mais de uma alternativa vazia", () => {
    const issues = getPublishIssues(
      deck({
        questions: [
          question({
            options: [
              { id: "A", text: " " },
              { id: "B", text: "Opção B" },
            ],
          }),
        ],
      }),
    );
    expect(issues).toEqual([{ reason: "empty_option", questionNumber: 1 }]);
  });

  it("identifica quais perguntas têm imagem oculta para os colegas", () => {
    const mixed = deck({
      questions: [
        question({ id: "q1", imageUrl: "data:image/png;base64,abc" }),
        question({ id: "q2", imageUrl: "https://externo.example.com/a.png" }),
        question({ id: "q3", imageUrl: "/images/local.png" }),
        question({ id: "q4", imageUrl: "https://lh3.googleusercontent.com/abc" }),
        question({ id: "q5", imageUrl: "blob:https://aulaplay.web.app/123" }),
        question({ id: "q6" }),
      ],
    });
    expect(getHiddenImageQuestions(mixed)).toEqual([2, 5]);
    expect(countHiddenImages(mixed)).toBe(2);
  });

  it("recusa acima do tamanho e de 50 perguntas", () => {
    const big = deck({ questions: [question({ explanation: "x".repeat(145_000) })] });
    expect(getPublishIssues(big)).toEqual([{ reason: "too_large" }]);
    const many = deck({ questions: Array.from({ length: 51 }, () => question()) });
    expect(getPublishIssues(many)).toContainEqual({ reason: "too_many_questions" });
  });
});

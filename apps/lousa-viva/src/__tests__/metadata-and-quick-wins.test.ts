import { describe, expect, it } from "vitest";
import {
  GameDeckSchema,
  GameSessionSummarySchema,
  LiveRoomPublicQuestionSchema,
} from "@lousa-viva/contracts";
import { createBlankMatch } from "@/lib/blank-match";
import {
  DECK_TRANSLATION_LANGUAGES,
  resolveDeckTranslationLanguage,
} from "@/lib/client-ingest";
import { buildDeckPdfBytes, buildDeckPptxBytes } from "@/lib/deck-export";
import { buildGameDeckFromMatchState } from "@/lib/deck-portability";
import {
  buildGameSessionSummary,
  gameReducer,
  type MatchState,
} from "@/lib/game-engine";
import {
  buildLiveRoomSummary,
  computeQuestionRemainingTimer,
  toLiveRoomCurrentQuestion,
  toLiveRoomPublicQuestions,
  type LiveRoomHostPayload,
} from "@/lib/live-room-firestore";
import { filterSavedDecks } from "@/lib/subject-suggestions";

// 1x1 transparent PNG data URI (safe, tiny, valid for pptxgenjs & jsPDF)
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function makeThreeQuestionMatch(subject?: string): MatchState {
  const base = createBlankMatch({
    sessionId: "sess_qw_001",
    title: "Revisão Inicial",
    subject,
    grade: "7º ano",
    ownerUid: "teacher-1",
  });
  let state = gameReducer(base, {
    type: "UPDATE_QUESTION",
    questionId: base.questions[0]!.id,
    patch: {
      prompt: "Pergunta 1",
      options: [
        { id: "A", text: "Um" },
        { id: "B", text: "Dois" },
        { id: "C", text: "Três" },
        { id: "D", text: "Quatro" },
      ],
      correctOptionId: "A",
      timeLimitSeconds: 20,
    },
  });
  state = gameReducer(state, {
    type: "ADD_QUESTION",
    question: {
      prompt: "Pergunta 2",
      options: [
        { id: "A", text: "Alfa" },
        { id: "B", text: "Beta" },
        { id: "C", text: "Gama" },
        { id: "D", text: "Delta" },
      ],
      correctOptionId: "C",
      timeLimitSeconds: 30,
    },
  });
  state = gameReducer(state, {
    type: "ADD_QUESTION",
    question: {
      prompt: "Pergunta 3",
      options: [
        { id: "A", text: "Norte" },
        { id: "B", text: "Sul" },
        { id: "C", text: "Leste" },
        { id: "D", text: "Oeste" },
      ],
      correctOptionId: "B",
      timeLimitSeconds: 60,
    },
  });
  return state;
}

describe("Edição de metadados e Quick Wins", () => {
  it("CT01: cria jogo do zero com disciplina e atualiza título/disciplina/ano no reducer", () => {
    const match = makeThreeQuestionMatch("Ciências");
    expect(match.subject).toBe("Ciências");
    expect(match.grade).toBe("7º ano");

    const updated = gameReducer(match, {
      type: "UPDATE_METADATA",
      title: "Ecossistemas e Cadeia Alimentar",
      subject: "Biologia",
      grade: "8º ano",
    });

    const deck = buildGameDeckFromMatchState(updated);
    expect(deck.title).toBe("Ecossistemas e Cadeia Alimentar");
    expect(deck.metadata.subject).toBe("Biologia");
    expect(deck.metadata.grade).toBe("8º ano");
  });

  it("CT02: filtra baralhos salvos por título, disciplina ou ano sem diferenciar acentos", () => {
    const decks = [
      { title: "Frações e Decimais", subject: "Matemática", grade: "6º ano" },
      { title: "Revolução Industrial", subject: "História", grade: "8º ano" },
      { title: "Ciclo da Água", subject: "Ciências", grade: "5º ano" },
    ];

    expect(filterSavedDecks(decks, "matematica")).toHaveLength(1);
    expect(filterSavedDecks(decks, "revolucao")).toHaveLength(1);
    expect(filterSavedDecks(decks, "5o ano")).toHaveLength(0);
    expect(filterSavedDecks(decks, "5º ano")).toHaveLength(1);
    expect(filterSavedDecks(decks, "   ")).toHaveLength(3);
  });

  it("CT03: reordena perguntas, aplica tempo em lote e inclui pt na tradução", () => {
    const match = makeThreeQuestionMatch("Ciências");
    const q1 = match.questions[0]!.id;
    const q2 = match.questions[1]!.id;
    const q3 = match.questions[2]!.id;

    // Boundary no-op
    expect(
      gameReducer(match, {
        type: "MOVE_QUESTION",
        questionId: q1,
        direction: "up",
      }).questions.map((q) => q.id),
    ).toEqual([q1, q2, q3]);

    // Move q2 up -> [q2, q1, q3]
    const movedUp = gameReducer(match, {
      type: "MOVE_QUESTION",
      questionId: q2,
      direction: "up",
    });
    expect(movedUp.questions.map((q) => q.id)).toEqual([q2, q1, q3]);

    // Move q2 down -> [q1, q2, q3]
    const movedDown = gameReducer(movedUp, {
      type: "MOVE_QUESTION",
      questionId: q2,
      direction: "down",
    });
    expect(movedDown.questions.map((q) => q.id)).toEqual([q1, q2, q3]);

    // Batch time apply
    const batchTimed = gameReducer(movedDown, {
      type: "APPLY_TIME_TO_ALL",
      timeLimitSeconds: 45,
    });
    expect(batchTimed.questions.every((q) => q.timeLimitSeconds === 45)).toBe(
      true,
    );

    // Translation includes pt
    expect(DECK_TRANSLATION_LANGUAGES.some((l) => l.code === "pt")).toBe(true);
    expect(resolveDeckTranslationLanguage("pt").shortTag).toBe("PT");
    expect(resolveDeckTranslationLanguage("pt-BR").code).toBe("pt");
  });

  it("CT04: propaga imageUrl e imageAlt seguros para QR Code e exportação PPTX/PDF", async () => {
    const safeQuestion = {
      id: "q_img_1",
      type: "multiple_choice" as const,
      prompt: "Observe o gráfico.",
      imageUrl: TINY_PNG_DATA_URL,
      imageAlt: "Gráfico de barras simples",
      options: [
        { id: "A" as const, text: "Aumenta" },
        { id: "B" as const, text: "Diminui" },
      ],
      correctOptionId: "A" as const,
      timeLimitSeconds: 30 as const,
      points: 1000,
      confidence: "high" as const,
    };
    const unsafeQuestion = {
      ...safeQuestion,
      id: "q_img_2",
      imageUrl: "javascript:alert(1)",
      imageAlt: "URL inválida",
    };

    const pub = toLiveRoomPublicQuestions([safeQuestion, unsafeQuestion]);
    expect(pub[0]?.imageUrl).toBe(TINY_PNG_DATA_URL);
    expect(pub[0]?.imageAlt).toBe("Gráfico de barras simples");
    expect(pub[1]?.imageUrl).toBeUndefined();
    expect(pub[1]?.imageAlt).toBeUndefined();

    // Schema validation
    expect(() => LiveRoomPublicQuestionSchema.parse(pub[0])).not.toThrow();

    const deck = GameDeckSchema.parse({
      deckId: "deck_img_1",
      lessonId: "lsn_img_1",
      contentHash: "hash_img_1",
      title: "Aula com Imagens",
      metadata: {
        subject: "Matemática",
        grade: "7º ano",
        bnccCodes: [],
        extractionMode: "deterministic",
      },
      questions: [safeQuestion],
      createdAt: new Date().toISOString(),
    });

    const pptxBytes = await buildDeckPptxBytes(deck);
    const pdfBytes = await buildDeckPdfBytes(deck);
    expect(pptxBytes.byteLength).toBeGreaterThan(1000);
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
  });

  it("CT05: congela cronômetro com pausedRemainingMs e propaga no payload público", () => {
    const startedAtMs = 1_000_000;
    const paused = toLiveRoomCurrentQuestion(
      {
        id: "q_1",
        type: "multiple_choice",
        prompt: "Quanto é 2+2?",
        options: [
          { id: "A", text: "3" },
          { id: "B", text: "4" },
        ],
        correctOptionId: "B",
        timeLimitSeconds: 30,
        points: 1000,
        confidence: "high",
      },
      1,
      1,
      startedAtMs,
      false,
      { deadlineMs: startedAtMs + 30_000, pausedRemainingMs: 12_500 },
    );

    expect(paused.pausedRemainingMs).toBe(12_500);
    expect(() => LiveRoomPublicQuestionSchema.parse(paused)).not.toThrow();

    const timer = computeQuestionRemainingTimer({
      startedAtMs: paused.startedAtMs,
      deadlineMs: paused.deadlineMs,
      pausedRemainingMs: paused.pausedRemainingMs,
      timeLimitSeconds: paused.timeLimitSeconds,
      nowMs: startedAtMs + 999_999,
    });
    expect(timer.paused).toBe(true);
    expect(timer.expired).toBe(false);
    expect(timer.remainingSeconds).toBe(13);
  });

  it("CT06: calcula optionCounts na Lousa e no QR Code e mantém retrocompatibilidade sem optionCounts", () => {
    // 1. Arena Lousa (team_battle)
    let state = makeThreeQuestionMatch("Ciências");
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 3 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1000 });
    const [t1, t2, t3] = state.teams;
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: t1!.id,
      optionId: "A",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: t2!.id,
      optionId: "C",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: t3!.id,
      optionId: "C",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    const boardSummary = buildGameSessionSummary(state);
    expect(boardSummary.questionStats[0]?.optionCounts).toEqual({
      A: 1,
      C: 2,
    });

    // 2. Sala QR Code
    const host: LiveRoomHostPayload = {
      pin: "123456",
      sessionId: "sess_qr_dist",
      deckId: "deck_qr_dist",
      lessonId: "lsn_qr_dist",
      title: "Sala QR",
      bnccCodes: [],
      pacingMode: "live_sync",
      allowCustomName: true,
      totalGames: 1,
      questions: [
        {
          id: "q_qr_1",
          type: "multiple_choice",
          prompt: "Capital do Brasil?",
          options: [
            { id: "A", text: "SP" },
            { id: "B", text: "RJ" },
            { id: "C", text: "Brasília" },
            { id: "D", text: "BH" },
          ],
          correctOptionId: "C",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
      ],
    };
    const qrSummary = buildLiveRoomSummary({
      host,
      startedAtMs: 1000,
      players: [
        {
          playerId: "p1",
          nickname: "Ana",
          score: 1000,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 2000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 100,
        },
        {
          playerId: "p2",
          nickname: "Beto",
          score: 0,
          correctCount: 0,
          answeredCount: 1,
          streak: 0,
          totalResponseMs: 3000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 150,
        },
      ],
      answers: [
        {
          answerId: "a1",
          playerId: "p1",
          questionId: "q_qr_1",
          optionId: "C",
          responseMs: 2000,
          submittedAtMs: 3000,
        },
        {
          answerId: "a2",
          playerId: "p2",
          questionId: "q_qr_1",
          optionId: "A",
          responseMs: 3000,
          submittedAtMs: 4000,
        },
      ],
    });
    expect(qrSummary.questionStats[0]?.optionCounts).toEqual({
      A: 1,
      B: 0,
      C: 1,
      D: 0,
    });

    // 3. Retrocompatibilidade com registro legado sem optionCounts
    const legacy = GameSessionSummarySchema.parse({
      sessionId: "sess_legacy",
      deckId: "deck_legacy",
      lessonId: "lsn_legacy",
      lessonTitle: "Legado",
      bnccCodes: [],
      mode: "qr_live",
      dynamic: "classic",
      totalParticipants: 1,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Antiga",
          correctOptionId: "A",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      completedAt: new Date().toISOString(),
      durationSeconds: 30,
    });
    expect(legacy.questionStats[0]?.optionCounts).toBeUndefined();
  });
});

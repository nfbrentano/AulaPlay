import { describe, expect, it } from "vitest";
import {
  CanonicalLessonPayloadSchema,
  GameDeckSchema,
  GameSessionSchema,
  GameSessionSummarySchema,
  formatZodErrors,
  toPublicGameSession,
} from "../index.js";

describe("CanonicalLessonPayloadSchema & Game schemas", () => {
  it("CT02: validates a complete 22-slide lesson payload with BNCC codes", () => {
    const slides = Array.from({ length: 22 }, (_, idx) => {
      const slideNumber = idx + 1;
      if (slideNumber === 1) {
        return {
          index: 1,
          kind: "cover" as const,
          title: "Sistema Solar — 6º Ano",
          bodyText: "Aula de Ciências sobre os planetas e órbitas.",
        };
      }
      if (slideNumber >= 17) {
        return {
          index: slideNumber,
          kind: "quiz" as const,
          title: `Questão ${slideNumber - 16}`,
          bodyText: `Pergunta sobre o planeta ${slideNumber - 16}`,
          imageUrl: "https://cdn.e-stacy.com.br/slides/solar.png",
          structuredQuiz: {
            question: `Qual característica pertence ao desafio ${slideNumber - 16}?`,
            options: ["Mercúrio", "Vênus", "Terra", "Marte"],
            correctIndex: 2,
            explanation: "A Terra possui água líquida em abundância na superfície.",
          },
        };
      }
      return {
        index: slideNumber,
        kind: "content" as const,
        title: `Conteúdo ${slideNumber}`,
        bodyText: `Explicação pedagógica do slide ${slideNumber}.`,
        bulletPoints: ["Ponto 1", "Ponto 2"],
      };
    });

    const payload = {
      schemaVersion: "1.0" as const,
      source: "stacy_api" as const,
      lesson: {
        id: "lsn_8742",
        title: "Sistema Solar e Movimentos da Terra",
        subject: "Ciências",
        grade: "6º Ano EF",
        bnccCodes: ["EF06CI05", "EF06CI13"],
        language: "pt-BR" as const,
        authorName: "Prof. Ana",
      },
      slides,
      returnUrl: "https://beta.e-stacy.com.br/aula/lsn_8742",
      callbackWebhook: {
        url: "https://api.e-stacy.com.br/webhooks/lousa",
        token: "wh_secret_123",
      },
    };

    const parsed = CanonicalLessonPayloadSchema.parse(payload);
    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.slides).toHaveLength(22);
    expect(parsed.lesson.bnccCodes).toEqual(["EF06CI05", "EF06CI13"]);
    expect(parsed.slides[16]?.structuredQuiz?.correctIndex).toBe(2);
  });

  it("validates GameDeck, GameSession, PublicGameSession and GameSessionSummary", () => {
    const now = "2026-11-25T12:00:00.000Z";
    const expires = "2026-11-26T12:00:00.000Z";

    const deck = GameDeckSchema.parse({
      deckId: "deck_1",
      lessonId: "lsn_8742",
      contentHash: "a".repeat(64),
      title: "Sistema Solar",
      metadata: {
        subject: "Ciências",
        grade: "6º Ano EF",
        bnccCodes: ["EF06CI05"],
        extractionMode: "deterministic",
      },
      questions: [
        {
          id: "q1",
          sourceSlideIndex: 17,
          type: "multiple_choice",
          prompt: "Qual é o planeta mais próximo do Sol?",
          options: [
            { id: "A", text: "Mercúrio" },
            { id: "B", text: "Vênus" },
            { id: "C", text: "Marte" },
            { id: "D", text: "Júpiter" },
          ],
          correctOptionId: "A",
          explanation: "Mercúrio possui a órbita mais interna do Sistema Solar.",
          bnccCode: "EF06CI05",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
      ],
      createdAt: now,
    });

    const session = GameSessionSchema.parse({
      sessionId: "sess_1",
      hostSecretHash: "hash_value",
      gameDeck: deck,
      source: "demo",
      returnUrl: "https://beta.e-stacy.com.br/aula/1",
      callbackWebhook: {
        url: "https://api.e-stacy.com.br/webhook",
        token: "secret-token",
      },
      createdAt: now,
      expiresAt: expires,
    });

    const publicSession = toPublicGameSession(session);
    expect(publicSession).not.toHaveProperty("hostSecretHash");
    expect(publicSession).not.toHaveProperty("callbackWebhook");
    expect(publicSession.sessionId).toBe("sess_1");

    const summary = GameSessionSummarySchema.parse({
      sessionId: "sess_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "teams_board",
      dynamic: "team_battle",
      totalParticipants: 4,
      overallAccuracy: 75,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 4,
          correctAnswers: 3,
          accuracyPercent: 75,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1000, correctCount: 1 },
      ],
      completedAt: now,
      durationSeconds: 180,
    });

    expect(summary.overallAccuracy).toBe(75);
  });

  it("CT03: rejects empty slides, unsupported schemaVersion, 1-option question and blank prompt", () => {
    const badLesson = CanonicalLessonPayloadSchema.safeParse({
      schemaVersion: "2.0",
      source: "demo",
      lesson: { id: "1", title: "Teste" },
      slides: [],
    });

    expect(badLesson.success).toBe(false);
    if (!badLesson.success) {
      const formatted = formatZodErrors(badLesson.error);
      const paths = formatted.map((issue) => issue.path);
      expect(paths).toContain("schemaVersion");
      expect(paths).toContain("slides");
    }

    const badDeck = GameDeckSchema.safeParse({
      deckId: "d1",
      lessonId: "l1",
      contentHash: "hash",
      title: "Deck inválido",
      metadata: { bnccCodes: [], extractionMode: "deterministic" },
      createdAt: "2026-11-25T12:00:00.000Z",
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "   ",
          options: [{ id: "A", text: "Única" }],
          correctOptionId: "B",
          confidence: "high",
        },
      ],
    });

    expect(badDeck.success).toBe(false);
    if (!badDeck.success) {
      const formatted = formatZodErrors(badDeck.error);
      const paths = formatted.map((issue) => issue.path);
      expect(paths).toContain("questions.0.prompt");
      expect(paths).toContain("questions.0.options");
      expect(paths).toContain("questions.0.correctOptionId");
    }
  });
});

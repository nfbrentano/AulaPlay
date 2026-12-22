import { describe, expect, it } from "vitest";
import {
  CanonicalLessonPayloadSchema,
  CryptoHackConfigSchema,
  CryptoHackEventSchema,
  CryptoHackPlayerFeedbackSchema,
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

    const tugSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_tug_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "teams_board",
      dynamic: "tug_of_war",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1000, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
      tugOfWar: {
        position: -1,
        targetPulls: 3,
      },
      completedAt: now,
      durationSeconds: 90,
    });
    expect(tugSummary.dynamic).toBe("tug_of_war");
    expect(tugSummary.tugOfWar?.position).toBe(-1);

    const qrSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_qr_summary",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "qr_live",
      dynamic: "classic",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 2,
          correctAnswers: 2,
          accuracyPercent: 100,
        },
      ],
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja Brilhante",
          score: 1250,
          correctCount: 1,
          answeredCount: 1,
          avgResponseMs: 2100,
        },
        {
          rank: 2,
          playerId: "p2",
          nickname: "Tigre Veloz",
          score: 1050,
          correctCount: 1,
          answeredCount: 1,
          avgResponseMs: 8500,
        },
      ],
      completedAt: now,
      durationSeconds: 120,
    });
    expect(qrSummary.playerRankings).toHaveLength(2);

    const memorySummary = GameSessionSummarySchema.parse({
      sessionId: "sess_memory_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "teams_board",
      dynamic: "memory_game",
      totalParticipants: 2,
      overallAccuracy: 80,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 2,
          correctAnswers: 1,
          accuracyPercent: 50,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 200, correctCount: 2 },
        { rank: 2, teamName: "Equipe Verde", score: 100, correctCount: 1 },
      ],
      completedAt: now,
      durationSeconds: 75,
    });
    expect(memorySummary.dynamic).toBe("memory_game");

    const gameshowSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_gameshow_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "teams_board",
      dynamic: "gameshow_quiz",
      totalParticipants: 3,
      overallAccuracy: 75,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 3,
          correctAnswers: 2,
          accuracyPercent: 67,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1750, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 1200, correctCount: 1 },
        { rank: 3, teamName: "Equipe Laranja", score: 0, correctCount: 0 },
      ],
      gameshow: {
        bonusPointsAwarded: 500,
        bonusRoundsCompleted: 1,
      },
      completedAt: now,
      durationSeconds: 120,
    });
    expect(gameshowSummary.dynamic).toBe("gameshow_quiz");
    expect(gameshowSummary.gameshow?.bonusPointsAwarded).toBe(500);

    const openBoxSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_openbox_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "teams_board",
      dynamic: "open_the_box",
      totalParticipants: 2,
      overallAccuracy: 67,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 3,
          correctAnswers: 2,
          accuracyPercent: 67,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1200, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 1000, correctCount: 1 },
      ],
      completedAt: now,
      durationSeconds: 140,
    });
    expect(openBoxSummary.dynamic).toBe("open_the_box");
    expect(openBoxSummary.teamRankings?.[0]?.score).toBe(1200);

    const anagramSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_anagram_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Vocabulário em Inglês",
      bnccCodes: ["EF06LI05"],
      mode: "teams_board",
      dynamic: "anagram",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Gerúndio do verbo brincar em inglês",
          correctOptionId: "A",
          bnccCode: "EF06LI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1200, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
      completedAt: now,
      durationSeconds: 45,
    });
    expect(anagramSummary.dynamic).toBe("anagram");

    const speedQuizSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_speed_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Sistema Solar",
      bnccCodes: ["EF06CI05"],
      mode: "qr_live",
      dynamic: "speed_quiz",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 2,
          correctAnswers: 2,
          accuracyPercent: 100,
        },
      ],
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja Rápida",
          score: 900,
          correctCount: 1,
          answeredCount: 1,
          avgResponseMs: 1500,
        },
        {
          rank: 2,
          playerId: "p2",
          nickname: "Lobo Calmo",
          score: 650,
          correctCount: 1,
          answeredCount: 1,
          avgResponseMs: 5250,
        },
      ],
      completedAt: now,
      durationSeconds: 30,
    });
    expect(speedQuizSummary.dynamic).toBe("speed_quiz");
    expect(speedQuizSummary.playerRankings?.[0]?.avgResponseMs).toBe(1500);

    const speakingSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_speaking_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Present Continuous Speaking",
      bnccCodes: ["EF06LI05"],
      mode: "teams_board",
      dynamic: "speaking_cards",
      totalParticipants: 1,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Are you reading a book right now?",
          correctOptionId: "A",
          bnccCode: "EF06LI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
        {
          questionId: "q2",
          prompt: "What are your friends doing?",
          correctOptionId: "B",
          bnccCode: "EF06LI05",
          totalAnswers: 0,
          correctAnswers: 0,
          accuracyPercent: 0,
        },
      ],
      completedAt: now,
      durationSeconds: 120,
    });
    expect(speakingSummary.dynamic).toBe("speaking_cards");

    const unjumbleSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_unjumble_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Present Continuous Questions",
      bnccCodes: ["EF06LI05"],
      mode: "teams_board",
      dynamic: "unjumble",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Forme a pergunta correta",
          correctOptionId: "A",
          bnccCode: "EF06LI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1150, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
      completedAt: now,
      durationSeconds: 45,
    });
    expect(unjumbleSummary.dynamic).toBe("unjumble");

    const flashCardsSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_flash_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Revisão Present Continuous",
      bnccCodes: ["EF06LI05"],
      mode: "teams_board",
      dynamic: "flash_cards",
      totalParticipants: 1,
      overallAccuracy: 67,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Pergunta 1",
          correctOptionId: "A",
          bnccCode: "EF06LI05",
          totalAnswers: 2,
          correctAnswers: 1,
          accuracyPercent: 50,
        },
        {
          questionId: "q2",
          prompt: "Pergunta 2",
          correctOptionId: "B",
          bnccCode: "EF06LI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      completedAt: now,
      durationSeconds: 90,
    });
    expect(flashCardsSummary.dynamic).toBe("flash_cards");

    const wheelSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_wheel_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Roleta Present Continuous",
      bnccCodes: ["EF06LI05"],
      mode: "teams_board",
      dynamic: "spin_the_wheel",
      totalParticipants: 2,
      overallAccuracy: 100,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual é o planeta mais próximo do Sol?",
          correctOptionId: "A",
          bnccCode: "EF06CI05",
          totalAnswers: 1,
          correctAnswers: 1,
          accuracyPercent: 100,
        },
      ],
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1000, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
      completedAt: now,
      durationSeconds: 70,
    });
    expect(wheelSummary.dynamic).toBe("spin_the_wheel");

    const cryptoSummary = GameSessionSummarySchema.parse({
      sessionId: "sess_crypto_1",
      deckId: "deck_1",
      lessonId: "lsn_8742",
      lessonTitle: "Crypto Hack — Revolução Industrial",
      bnccCodes: ["EF08HI03"],
      mode: "qr_live",
      dynamic: "crypto_hack",
      totalParticipants: 3,
      overallAccuracy: 85,
      questionStats: [
        {
          questionId: "q1",
          prompt: "Qual invenção impulsionou a indústria têxtil?",
          correctOptionId: "A",
          bnccCode: "EF08HI03",
          totalAnswers: 5,
          correctAnswers: 4,
          accuracyPercent: 80,
        },
      ],
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja Rápida",
          score: 1250,
          correctCount: 6,
          answeredCount: 7,
        },
      ],
      completedAt: now,
      durationSeconds: 300,
    });
    expect(cryptoSummary.dynamic).toBe("crypto_hack");

    const cryptoConfig = CryptoHackConfigSchema.parse({
      endCondition: "time",
      durationSeconds: 300,
      targetCrypto: 1000,
      hacksEnabled: true,
    });
    expect(cryptoConfig.durationSeconds).toBe(300);

    const cryptoEvent = CryptoHackEventSchema.parse({
      eventId: "evt_1",
      type: "hack_success",
      actorId: "p1",
      actorNickname: "Coruja Rápida",
      targetId: "p2",
      targetNickname: "Raposa Astuta",
      amount: 125,
      blocked: false,
      message: "Coruja Rápida hackeou Raposa Astuta (-125 Crypto)!",
      createdAtMs: Date.now(),
    });
    expect(cryptoEvent.amount).toBe(125);

    const feedback = CryptoHackPlayerFeedbackSchema.parse({
      requestId: "req_1",
      kind: "hack_attempt",
      outcome: "hack_success",
      deltaCrypto: 125,
      peerNickname: "Raposa Astuta",
      updatedAtMs: Date.now(),
    });
    expect(feedback.outcome).toBe("hack_success");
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

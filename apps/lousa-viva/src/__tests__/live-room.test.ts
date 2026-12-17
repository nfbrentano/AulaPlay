import { describe, expect, it } from "vitest";
import {
  buildLiveRoomSummary,
  computeLiveAnswerScore,
  generateLiveRoomQrSvg,
  toLiveRoomCurrentQuestion,
  toLiveRoomPublicQuestions,
  type LiveRoomHostPayload,
} from "@/lib/live-room-firestore";
import { buildPlayerRankings } from "@/lib/pedagogical-report";
import { findAvailableRoomPin } from "@/lib/realtime-client";

const SAMPLE_HOST: LiveRoomHostPayload = {
  pin: "482910",
  sessionId: "sess_live_1",
  deckId: "deck_1",
  lessonId: "lsn_1",
  title: "Fração e Ecologia (2 jogos)",
  subject: "Matemática",
  grade: "6º Ano",
  bnccCodes: ["EF06MA07"],
  pacingMode: "live_sync",
  allowCustomName: false,
  totalGames: 2,
  startedAtMs: 1_000,
  questions: [
    {
      id: "q1",
      gameTitle: "Jogo 1 · Frações",
      type: "multiple_choice",
      prompt: "Quanto é 1/2 + 1/2?",
      options: [
        { id: "A", text: "1" },
        { id: "B", text: "2" },
      ],
      correctOptionId: "A",
      explanation: "Duas metades formam um inteiro.",
      bnccCode: "EF06MA07",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    },
    {
      id: "deck2_q1",
      gameTitle: "Jogo 2 · Decimais",
      type: "multiple_choice",
      prompt: "Quanto é 0,5 + 0,5?",
      options: [
        { id: "A", text: "0,10" },
        { id: "B", text: "1,0" },
      ],
      correctOptionId: "B",
      explanation: "Cinco décimos mais cinco décimos equivalem a 1,0.",
      bnccCode: "EF06MA07",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    },
  ],
};

describe("Live Rooms (Spark Free Firestore) & Player Ranking", () => {
  it("CT01: avoids PIN collisions, builds QR SVG for /j/<pin> and strips correctOptionId while active", async () => {
    const taken = new Set(["111111"]);
    const candidates = ["111111", "482910"];
    let cursor = 0;

    const pin = await findAvailableRoomPin({
      lookupRoom: async (p) => (taken.has(p) ? { pin: p } : null),
      generatePin: () => candidates[cursor++] ?? "999999",
      maxAttempts: 5,
    });
    expect(pin).toBe("482910");

    const svg = await generateLiveRoomQrSvg("https://aulaplay-web.web.app/j/482910");
    expect(svg).toContain("<svg");

    const publicList = toLiveRoomPublicQuestions(SAMPLE_HOST.questions);
    expect(publicList).toHaveLength(2);
    expect(publicList[0]?.correctOptionId).toBeUndefined();
    expect(publicList[0]?.explanation).toBeUndefined();
    expect(publicList[1]?.gameTitle).toBe("Jogo 2 · Decimais");

    const activeQ = toLiveRoomCurrentQuestion(
      SAMPLE_HOST.questions[0]!,
      1,
      2,
      1_000,
      false,
    );
    expect(activeQ.correctOptionId).toBeUndefined();
    expect(activeQ.explanation).toBeUndefined();

    const revealedQ = toLiveRoomCurrentQuestion(
      SAMPLE_HOST.questions[0]!,
      1,
      2,
      1_000,
      true,
    );
    expect(revealedQ.correctOptionId).toBe("A");
    expect(revealedQ.explanation).toContain("inteiro");
  });

  it("CT03: calculates speed/streak score and accumulates across multi-game questions", () => {
    const fast = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 2_000,
      timeLimitSeconds: 30,
      nextStreak: 1,
    });
    const slow = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 20_000,
      timeLimitSeconds: 30,
      nextStreak: 1,
    });
    const streakBonus = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 2_000,
      timeLimitSeconds: 30,
      nextStreak: 2,
    });
    const wrong = computeLiveAnswerScore({
      isCorrect: false,
      basePoints: 1000,
      responseMs: 1_000,
      timeLimitSeconds: 30,
      nextStreak: 0,
    });

    expect(fast).toBeGreaterThan(slow);
    expect(streakBonus).toBe(fast + 100);
    expect(wrong).toBe(0);
  });

  it("CT04: ranks players deterministically with ties and 0-point participants, producing valid GameSessionSummary", () => {
    const rankings = buildPlayerRankings([
      {
        playerId: "p3",
        nickname: "Tigre Veloz",
        score: 0,
        correctCount: 0,
        answeredCount: 0,
        totalResponseMs: 0,
      },
      {
        playerId: "p1",
        nickname: "Coruja Brilhante",
        score: 2300,
        correctCount: 2,
        answeredCount: 2,
        totalResponseMs: 4_000,
      },
      {
        playerId: "p2",
        nickname: "Águia Solar",
        score: 2300,
        correctCount: 2,
        answeredCount: 2,
        totalResponseMs: 4_000,
      },
      {
        playerId: "p4",
        nickname: "Lince Gentil",
        score: 1200,
        correctCount: 1,
        answeredCount: 2,
        totalResponseMs: 8_000,
      },
    ]);

    expect(rankings[0]?.rank).toBe(1);
    expect(rankings[1]?.rank).toBe(1);
    expect(rankings[2]?.rank).toBe(3);
    expect(rankings[2]?.playerId).toBe("p4");
    expect(rankings[3]?.rank).toBe(4);
    expect(rankings[3]?.score).toBe(0);

    const summary = buildLiveRoomSummary({
      host: SAMPLE_HOST,
      players: [
        {
          playerId: "p1",
          nickname: "Coruja Brilhante",
          score: 2300,
          correctCount: 2,
          answeredCount: 2,
          streak: 2,
          totalResponseMs: 4_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p3",
          nickname: "Tigre Veloz",
          score: 0,
          correctCount: 0,
          answeredCount: 0,
          streak: 0,
          totalResponseMs: 0,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_100,
        },
      ],
      answers: [
        {
          answerId: "p1_q1",
          playerId: "p1",
          questionId: "q1",
          optionId: "A",
          responseMs: 2_000,
          submittedAtMs: 3_000,
        },
        {
          answerId: "p1_deck2_q1",
          playerId: "p1",
          questionId: "deck2_q1",
          optionId: "B",
          responseMs: 2_000,
          submittedAtMs: 6_000,
        },
      ],
      startedAtMs: 1_000,
      completedAt: new Date(61_000),
    });

    expect(summary.mode).toBe("qr_live");
    expect(summary.totalParticipants).toBe(2);
    expect(summary.playerRankings).toHaveLength(2);
    expect(summary.playerRankings?.[0]?.nickname).toBe("Coruja Brilhante");
    expect(summary.playerRankings?.[1]?.score).toBe(0);
    expect(summary.overallAccuracy).toBe(100);
  });
});

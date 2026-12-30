import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EXIT_FLOW_DICTIONARY,
  getExitFlowMessages,
  normalizeExitFlowLocale,
} from "@/lib/exit-flow-i18n";
import {
  computeCryptoReward,
  createMiniChallengePuzzle,
  drawThreeTerminals,
  evaluateCryptoHackRequestEligibility,
  generateVaultPasswordOptions,
  getCycleQuestionId,
  resolveCryptoHackTransfer,
  sha256Hex,
  shuffleQuestionsForCycle,
  stripCycleQuestionSuffix,
  toPublicPlayerId,
} from "@/lib/crypto-hack";
import {
  buildLiveRoomSummary,
  computeLiveAnswerScore,
  computeQuestionRemainingTimer,
  generateLiveRoomQrSvg,
  generatePrivatePlayerId,
  loadConsumedCryptoHackKeys,
  saveConsumedCryptoHackKeys,
  toLiveRoomCurrentQuestion,
  toLiveRoomPublicQuestions,
  toPublicPlayerRankings,
  type LiveRoomHostPayload,
} from "@/lib/live-room-firestore";
import { buildPlayerRankings } from "@/lib/pedagogical-report";
import { hasAllActivePlayersAnswered } from "@/lib/live-room-grading";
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

  it("D01 & CA07: preserves partial scores and answers in summary for students who left voluntarily", () => {
    const summary = buildLiveRoomSummary({
      host: SAMPLE_HOST,
      players: [
        {
          playerId: "p1",
          nickname: "Coruja Brilhante",
          score: 1200,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 3_000,
          kicked: false,
          left: true,
          leftAtMs: 5_000,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p2",
          nickname: "Águia Solar",
          score: 2100,
          correctCount: 2,
          answeredCount: 2,
          streak: 2,
          totalResponseMs: 4_000,
          kicked: false,
          left: false,
          lastFeedback: null,
          joinedAtMs: 1_100,
        },
        {
          playerId: "p_kicked",
          nickname: "Removido",
          score: 500,
          correctCount: 1,
          answeredCount: 1,
          streak: 0,
          totalResponseMs: 5_000,
          kicked: true,
          lastFeedback: null,
          joinedAtMs: 1_200,
        },
      ],
      answers: [
        {
          answerId: "p1_q1",
          playerId: "p1",
          questionId: "q1",
          optionId: "A",
          responseMs: 3_000,
          submittedAtMs: 4_000,
        },
        {
          answerId: "p2_q1",
          playerId: "p2",
          questionId: "q1",
          optionId: "A",
          responseMs: 2_000,
          submittedAtMs: 3_500,
        },
      ],
      startedAtMs: 1_000,
      completedAt: new Date(61_000),
    });

    // p1 (left voluntarily) stays in report; p_kicked is excluded
    expect(summary.totalParticipants).toBe(2);
    expect(summary.playerRankings?.map((r) => r.playerId)).toEqual(["p2", "p1"]);
    expect(summary.playerRankings?.[1]?.score).toBe(1200);
  });

  it("CT08 (CA10): provides complete pt-BR and en-US exit-flow dictionary parity", () => {
    const ptKeys = Object.keys(EXIT_FLOW_DICTIONARY["pt-BR"]).sort();
    const enKeys = Object.keys(EXIT_FLOW_DICTIONARY["en-US"]).sort();
    expect(enKeys).toEqual(ptKeys);

    for (const key of ptKeys) {
      const k = key as keyof typeof EXIT_FLOW_DICTIONARY["pt-BR"];
      expect(EXIT_FLOW_DICTIONARY["pt-BR"][k].trim().length).toBeGreaterThan(0);
      expect(EXIT_FLOW_DICTIONARY["en-US"][k].trim().length).toBeGreaterThan(0);
    }

    expect(normalizeExitFlowLocale("en")).toBe("en-US");
    expect(normalizeExitFlowLocale("en-US")).toBe("en-US");
    expect(normalizeExitFlowLocale("pt-BR")).toBe("pt-BR");

    const enMsgs = getExitFlowMessages("en-US");
    expect(enMsgs.studentExitButton).toBe("Leave game");
    expect(enMsgs.studentConfirmAction).toBe("Leave game");
    expect(enMsgs.teacherEndMatchButton).toBe("End game");
    expect(enMsgs.studentJoinAnotherClass).toBe("Join another room");

    const defaultMsgs = getExitFlowMessages();
    expect(defaultMsgs.studentExitButton).toBe("Sair do jogo");
  });

  it("CT09 (CA03, CA04): firestore.rules restricts student voluntary self-leave to left/leftAt/lastActiveAt only", () => {
    const rules = readFileSync(
      resolve(process.cwd(), "../../firestore.rules"),
      "utf8",
    );
    expect(rules).toContain("affectedKeys().hasOnly(['left', 'leftAt', 'lastActiveAt'])");
    expect(rules).toContain("request.resource.data.left == true");
    expect(rules).toContain("resource.data.kicked == false");
    expect(rules).toContain("resource.data.get('left', false) == false");
    expect(rules).toContain("'dynamic'");
    expect(rules).toContain("data.dynamic in ['classic', 'speed_quiz', 'crypto_hack']");
    expect(rules).toContain("match /secrets/{playerId}");
    expect(rules).toContain("match /hackRequests/{requestId}");
    expect(rules).toContain("match /events/{eventId}");
    expect(rules).toContain("allow get, list, delete: if isLiveRoomOwner(pin);");
    expect(rules).toContain("isValidLiveRoomSecret");
    expect(rules).toContain("isValidLiveRoomHackRequest");
    expect(rules).toContain("isValidLiveRoomEvent");
  });

  it("Speed Quiz CT01-CT03: computes proportional speed_quiz score (>= 0.5 floor), local startedAtMs timer, and Top-5 ranking", () => {
    const score2s = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 2_000,
      timeLimitSeconds: 15,
      nextStreak: 3,
      dynamic: "speed_quiz",
    });
    const score5s = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 5_000,
      timeLimitSeconds: 15,
      nextStreak: 3,
      dynamic: "speed_quiz",
    });
    const score10s = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 10_000,
      timeLimitSeconds: 15,
      nextStreak: 1,
      dynamic: "speed_quiz",
    });
    const scoreWrong = computeLiveAnswerScore({
      isCorrect: false,
      basePoints: 1000,
      responseMs: 1_000,
      timeLimitSeconds: 15,
      nextStreak: 0,
      dynamic: "speed_quiz",
    });

    expect(score2s).toBe(867);
    expect(score5s).toBe(667);
    expect(score10s).toBe(500);
    expect(scoreWrong).toBe(0);
    expect(score2s).toBeGreaterThan(score5s);
    expect(score5s).toBeGreaterThan(score10s);

    const activeTimer = computeQuestionRemainingTimer({
      startedAtMs: 10_000,
      timeLimitSeconds: 15,
      nowMs: 15_000,
    });
    expect(activeTimer.remainingSeconds).toBe(10);
    expect(activeTimer.expired).toBe(false);

    const expiredTimer = computeQuestionRemainingTimer({
      startedAtMs: 10_000,
      timeLimitSeconds: 15,
      nowMs: 25_000,
    });
    expect(expiredTimer.remainingSeconds).toBe(0);
    expect(expiredTimer.progressPercent).toBe(0);
    expect(expiredTimer.expired).toBe(true);

    const summary = buildLiveRoomSummary({
      host: { ...SAMPLE_HOST, dynamic: "speed_quiz" },
      players: [
        {
          playerId: "p1",
          nickname: "Falcão",
          score: 867,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 2_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p2",
          nickname: "Coruja",
          score: 667,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 5_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p3",
          nickname: "Lince",
          score: 500,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 10_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p4",
          nickname: "Raposa",
          score: 510,
          correctCount: 1,
          answeredCount: 1,
          streak: 1,
          totalResponseMs: 7_350,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
        {
          playerId: "p5",
          nickname: "Lobo",
          score: 0,
          correctCount: 0,
          answeredCount: 1,
          streak: 0,
          totalResponseMs: 12_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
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
      ],
      startedAtMs: 1_000,
      completedAt: new Date(31_000),
    });

    expect(summary.dynamic).toBe("speed_quiz");
    expect(summary.playerRankings?.slice(0, 5).map((r) => r.nickname)).toEqual([
      "Falcão",
      "Coruja",
      "Raposa",
      "Lince",
      "Lobo",
    ]);
    expect(summary.playerRankings?.[0]?.avgResponseMs).toBe(2_000);
  });

  it("Crypto Hack CT01-CT04: vault passwords, terminal rewards, mini-challenge, shield blocking, 25% transfer floor, and loop stat normalization", () => {
    // Vault password generation produces 4 distinct non-empty safe codes
    const pwOpts = generateVaultPasswordOptions();
    expect(pwOpts).toHaveLength(4);
    expect(new Set(pwOpts).size).toBe(4);

    // Terminal draws respect hacksEnabled & hasTargets
    const noHackTerminals = drawThreeTerminals({
      hacksEnabled: false,
      hasTargets: true,
    });
    expect(noHackTerminals).toHaveLength(3);
    expect(noHackTerminals.some((t) => t.rewardType === "hack")).toBe(false);
    expect(new Set(noHackTerminals.map((t) => t.rewardType)).size).toBe(3);

    const noTargetsTerminals = drawThreeTerminals({
      hacksEnabled: true,
      hasTargets: false,
    });
    expect(noTargetsTerminals.some((t) => t.rewardType === "hack")).toBe(false);

    // Reward math
    expect(computeCryptoReward({ rewardType: "flat_25", currentScore: 0 })).toEqual({
      deltaPoints: 25,
      activatesShield: false,
    });
    expect(computeCryptoReward({ rewardType: "plus_50_pct", currentScore: 20 })).toEqual({
      deltaPoints: 15,
      activatesShield: false,
    });
    expect(computeCryptoReward({ rewardType: "plus_50_pct", currentScore: 101 })).toEqual({
      deltaPoints: 51,
      activatesShield: false,
    });
    expect(computeCryptoReward({ rewardType: "double", currentScore: 0 })).toEqual({
      deltaPoints: 25,
      activatesShield: false,
    });
    expect(computeCryptoReward({ rewardType: "double", currentScore: 140 })).toEqual({
      deltaPoints: 140,
      activatesShield: false,
    });
    expect(computeCryptoReward({ rewardType: "shield", currentScore: 50 })).toEqual({
      deltaPoints: 0,
      activatesShield: true,
    });
    expect(
      computeCryptoReward({
        rewardType: "mini_bonus",
        currentScore: 10,
        miniChallengeSuccess: true,
      }),
    ).toEqual({ deltaPoints: 60, activatesShield: false });

    const puzzle = createMiniChallengePuzzle();
    expect(puzzle.targetsAscending).toHaveLength(4);
    expect(puzzle.shuffledButtons).toHaveLength(4);
    expect([...puzzle.shuffledButtons].sort((a, b) => a - b)).toEqual(
      puzzle.targetsAscending,
    );

    // Hack transfer logic (wrong password, shield block, valid transfer >=10 min, never negative)
    expect(
      resolveCryptoHackTransfer({
        attackerScore: 100,
        targetScore: 200,
        targetShieldActive: false,
        guessedPassword: "WRONG-1",
        targetSecretPassword: "SOLAR-7",
      }),
    ).toEqual({
      outcome: "hack_wrong_password",
      stolenAmount: 0,
      newAttackerScore: 100,
      newTargetScore: 200,
      targetShieldRemaining: false,
    });

    expect(
      resolveCryptoHackTransfer({
        attackerScore: 100,
        targetScore: 200,
        targetShieldActive: true,
        guessedPassword: "SOLAR-7",
        targetSecretPassword: "SOLAR-7",
      }),
    ).toEqual({
      outcome: "hack_blocked",
      stolenAmount: 0,
      newAttackerScore: 100,
      newTargetScore: 200,
      targetShieldRemaining: false,
    });

    expect(
      resolveCryptoHackTransfer({
        attackerScore: 100,
        targetScore: 200,
        targetShieldActive: false,
        guessedPassword: "SOLAR-7",
        targetSecretPassword: "SOLAR-7",
      }),
    ).toEqual({
      outcome: "hack_success",
      stolenAmount: 50,
      newAttackerScore: 150,
      newTargetScore: 150,
      targetShieldRemaining: false,
    });

    // Minimum floor of 10, capped at existing target score of 6
    expect(
      resolveCryptoHackTransfer({
        attackerScore: 20,
        targetScore: 6,
        targetShieldActive: false,
        guessedPassword: "SOLAR-7",
        targetSecretPassword: "SOLAR-7",
      }),
    ).toEqual({
      outcome: "hack_success",
      stolenAmount: 6,
      newAttackerScore: 26,
      newTargetScore: 0,
      targetShieldRemaining: false,
    });

    // Deck shuffling & continuous loop normalization onto canonical question ids
    const shuffled = shuffleQuestionsForCycle(SAMPLE_HOST.questions);
    expect(shuffled).toHaveLength(SAMPLE_HOST.questions.length);
    const cycledQ1 = getCycleQuestionId("q1", 2);
    expect(cycledQ1).toBe("q1__r2");
    expect(stripCycleQuestionSuffix(cycledQ1)).toBe("q1");

    const cryptoSummary = buildLiveRoomSummary({
      host: { ...SAMPLE_HOST, dynamic: "crypto_hack", pacingMode: "self_paced" },
      players: [
        {
          playerId: "p1",
          nickname: "Coruja",
          score: 350,
          correctCount: 2,
          answeredCount: 2,
          streak: 2,
          totalResponseMs: 3_000,
          kicked: false,
          lastFeedback: null,
          joinedAtMs: 1_000,
        },
      ],
      answers: [
        {
          answerId: "p1_q1",
          playerId: "p1",
          questionId: "q1",
          optionId: "A",
          responseMs: 1_500,
          submittedAtMs: 2_000,
        },
        {
          answerId: "p1_q1__r1",
          playerId: "p1",
          questionId: "q1__r1",
          optionId: "A",
          responseMs: 1_500,
          submittedAtMs: 4_000,
        },
      ],
      startedAtMs: 1_000,
      completedAt: new Date(301_000),
    });

    expect(cryptoSummary.dynamic).toBe("crypto_hack");
    expect(cryptoSummary.questionStats[0]?.totalAnswers).toBe(2);
    expect(cryptoSummary.questionStats[0]?.correctAnswers).toBe(2);
    expect(cryptoSummary.durationSeconds).toBe(300);
  });

  it("hasAllActivePlayersAnswered só retorna true quando há ativos e todos responderam à pergunta atual", () => {
    expect(
      hasAllActivePlayersAnswered({
        activePlayers: [],
        answers: [],
        questionId: "q1",
      }),
    ).toBe(false);

    expect(
      hasAllActivePlayersAnswered({
        activePlayers: [{ playerId: "p1" }, { playerId: "p2" }],
        answers: [
          { playerId: "p1", questionId: "q1" },
          { playerId: "p2", questionId: "q0" },
          { playerId: "p1", questionId: "q1" },
        ],
        questionId: "q1",
      }),
    ).toBe(false);

    expect(
      hasAllActivePlayersAnswered({
        activePlayers: [{ playerId: "p1" }, { playerId: "p2" }],
        answers: [
          { playerId: "p1", questionId: "q1" },
          { playerId: "p2", questionId: "q1" },
        ],
        questionId: "q1",
      }),
    ).toBe(true);

    // Excludes kicked/left player when caller passes only activePlayers.
    expect(
      hasAllActivePlayersAnswered({
        activePlayers: [{ playerId: "p1" }],
        answers: [{ playerId: "p1", questionId: "q1" }],
        questionId: "q1",
      }),
    ).toBe(true);
  });

  it("CT01 (CA01, CA02, CA03): isolates 128-bit private playerId from deterministic pub_... public rankings and embeds Crypto Hack passwordOptions only when provided", () => {
    const privateP1 = generatePrivatePlayerId();
    const privateP2 = generatePrivatePlayerId();

    expect(privateP1).toMatch(/^pl_[0-9a-f]{32}$/);
    expect(privateP2).toMatch(/^pl_[0-9a-f]{32}$/);
    expect(privateP1).not.toBe(privateP2);

    // Verify pure SHA-256 implementation matches Node's native FIPS SHA-256 byte-for-byte
    const expectedHash = createHash("sha256").update(privateP1).digest("hex");
    expect(sha256Hex(privateP1)).toBe(expectedHash);
    expect(toPublicPlayerId(privateP1)).toBe(`pub_${expectedHash.slice(0, 32)}`);
    expect(toPublicPlayerId(privateP1)).toBe(toPublicPlayerId(privateP1));
    expect(toPublicPlayerId(privateP1)).not.toContain(privateP1);

    const internalRankings = buildPlayerRankings([
      {
        playerId: privateP1,
        nickname: "Coruja",
        score: 500,
        correctCount: 2,
        answeredCount: 2,
        totalResponseMs: 3_000,
      },
      {
        playerId: privateP2,
        nickname: "Raposa",
        score: 300,
        correctCount: 1,
        answeredCount: 2,
        totalResponseMs: 4_000,
      },
    ]);

    // Classic / Speed Quiz public rankings omit passwordOptions and never expose private playerId
    const classicPublic = toPublicPlayerRankings(internalRankings);
    const serializedClassic = JSON.stringify(classicPublic);
    expect(serializedClassic).not.toContain(privateP1);
    expect(serializedClassic).not.toContain(privateP2);
    expect(classicPublic[0]?.playerId).toBe(toPublicPlayerId(privateP1));
    expect(classicPublic[0]?.passwordOptions).toBeUndefined();

    // Mobile controller finds its own position using toPublicPlayerId(playerId) (CA02)
    const myPublicId = toPublicPlayerId(privateP2);
    const ownEntry = classicPublic.find((entry) => entry.playerId === myPublicId);
    expect(ownEntry?.rank).toBe(2);
    expect(ownEntry?.nickname).toBe("Raposa");

    // Crypto Hack public rankings embed public decoy passwordOptions without private playerId (CA03)
    const p2VaultOptions = ["SOLAR-7", "PIXEL-9", "COMETA-4", "MATRIX-8"];
    const cryptoPublic = toPublicPlayerRankings(internalRankings, {
      passwordOptionsByPlayerId: new Map([
        [privateP1, ["ASTRO-5", "NEXUS-7", "ALPHA-2", "SPARK-3"]],
        [privateP2, p2VaultOptions],
      ]),
    });
    expect(JSON.stringify(cryptoPublic)).not.toContain(privateP1);
    expect(JSON.stringify(cryptoPublic)).not.toContain(privateP2);
    const opponentsForP1 = cryptoPublic.filter(
      (entry) => entry.playerId !== toPublicPlayerId(privateP1),
    );
    expect(opponentsForP1).toHaveLength(1);
    expect(opponentsForP1[0]?.playerId).toBe(toPublicPlayerId(privateP2));
    expect(opponentsForP1[0]?.passwordOptions).toEqual(p2VaultOptions);
  });

  it("CT02 (CA05, CA06): validates Crypto Hack request eligibility, blocks wrong/missing answers and replays, persists consumed keys in sessionStorage, and resolves public targetId", () => {
    const attackerPrivate = generatePrivatePlayerId();
    const targetPrivate = generatePrivatePlayerId();
    const leftPrivate = generatePrivatePlayerId();
    const targetPublic = toPublicPlayerId(targetPrivate);

    const players = [
      { playerId: attackerPrivate, kicked: false, left: false },
      { playerId: targetPrivate, kicked: false, left: false },
      { playerId: leftPrivate, kicked: false, left: true },
    ];
    const questions = [
      { id: "q1", correctOptionId: "A" },
      { id: "q2", correctOptionId: "B" },
    ];
    const consumed = new Set<string>();

    // 1. Missing answer -> rejected
    const noAnswer = evaluateCryptoHackRequestEligibility({
      request: {
        requestId: `${attackerPrivate}_q1`,
        attackerId: attackerPrivate,
        questionId: "q1",
        kind: "terminal_reward",
      },
      players,
      answers: [],
      questions,
      consumedKeys: consumed,
    });
    expect(noAnswer).toMatchObject({
      eligible: false,
      reason: "missing_answer",
    });

    // 2. Wrong answer -> rejected and not consumed
    const wrongAnswer = evaluateCryptoHackRequestEligibility({
      request: {
        requestId: `${attackerPrivate}_q2`,
        attackerId: attackerPrivate,
        questionId: "q2",
        kind: "terminal_reward",
      },
      players,
      answers: [
        {
          answerId: `${attackerPrivate}_q2`,
          playerId: attackerPrivate,
          questionId: "q2",
          optionId: "A", // wrong (correct is B)
        },
      ],
      questions,
      consumedKeys: consumed,
    });
    expect(wrongAnswer).toMatchObject({
      eligible: false,
      reason: "wrong_answer",
    });

    // 3. Correct answer + hack_attempt with public targetId -> approved & resolves real targetId
    const validHack = evaluateCryptoHackRequestEligibility({
      request: {
        requestId: `${attackerPrivate}_q1__r1`,
        attackerId: attackerPrivate,
        questionId: "q1__r1",
        kind: "hack_attempt",
        targetId: targetPublic,
      },
      players,
      answers: [
        {
          answerId: `${attackerPrivate}_q1__r1`,
          playerId: attackerPrivate,
          questionId: "q1__r1",
          optionId: "A", // correct for canonical q1
        },
      ],
      questions,
      consumedKeys: consumed,
    });
    expect(validHack).toEqual({
      eligible: true,
      consumptionKey: `${attackerPrivate}_q1__r1`,
      questionId: "q1__r1",
      resolvedTargetId: targetPrivate,
    });

    // 4. Replay of the same (attackerId, questionId) -> rejected
    const replay = evaluateCryptoHackRequestEligibility({
      request: {
        requestId: `${attackerPrivate}_q1__r1`,
        attackerId: attackerPrivate,
        questionId: "q1__r1",
        kind: "terminal_reward",
      },
      players,
      answers: [
        {
          answerId: `${attackerPrivate}_q1__r1`,
          playerId: attackerPrivate,
          questionId: "q1__r1",
          optionId: "A",
        },
      ],
      questions,
      consumedKeys: consumed,
    });
    expect(replay).toMatchObject({
      eligible: false,
      reason: "already_consumed",
    });

    // 5. Attempting to pass raw private targetId instead of pub_... -> rejected
    const rawPrivateTargetAttempt = evaluateCryptoHackRequestEligibility({
      request: {
        requestId: `${attackerPrivate}_q1`,
        attackerId: attackerPrivate,
        questionId: "q1",
        kind: "hack_attempt",
        targetId: targetPrivate,
      },
      players,
      answers: [
        {
          answerId: `${attackerPrivate}_q1`,
          playerId: attackerPrivate,
          questionId: "q1",
          optionId: "A",
        },
      ],
      questions,
      consumedKeys: consumed,
    });
    expect(rawPrivateTargetAttempt).toMatchObject({
      eligible: false,
      reason: "invalid_target",
    });

    // 6. Verify sessionStorage anti-replay persistence across simulated teacher reload
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
        },
      },
    });
    try {
      saveConsumedCryptoHackKeys("482910", consumed, "sess_live_1");
      const reloaded = loadConsumedCryptoHackKeys("482910", "sess_live_1");
      expect(reloaded.has(`${attackerPrivate}_q1__r1`)).toBe(true);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          writable: true,
          value: prevWindow,
        });
      }
    }
  });

  it("CT05 (CA04, CA05): firestore.rules blocks answers from left students and binds hackRequests to pre-existing answers and pub_... targetIds", () => {
    const rules = readFileSync(
      resolve(process.cwd(), "../../firestore.rules"),
      "utf8",
    );

    // CA04: answers require player not kicked AND not voluntarily left
    expect(rules).toContain(
      "get(/databases/$(database)/documents/liveRooms/$(pin)/players/$(request.resource.data.playerId)).data.get('left', false) == false",
    );

    // CA05 & CA03: hackRequests require deterministic attackerId_questionId, pre-existing answer doc, and pub_... targetId
    expect(rules).toContain(
      "data.requestId == data.attackerId + '_' + data.questionId",
    );
    expect(rules).toContain(
      "exists(/databases/$(database)/documents/liveRooms/$(pin)/answers/$(requestId))",
    );
    expect(rules).toContain(
      "get(/databases/$(database)/documents/liveRooms/$(pin)/answers/$(requestId)).data.playerId == request.resource.data.attackerId",
    );
    expect(rules).toContain(
      "get(/databases/$(database)/documents/liveRooms/$(pin)/answers/$(requestId)).data.questionId == request.resource.data.questionId",
    );
    expect(rules).toContain("data.targetId.matches('^pub_[0-9a-f]{16,60}$')");
    expect(rules).not.toContain(
      "exists(/databases/$(database)/documents/liveRooms/$(pin)/players/$(request.resource.data.targetId))",
    );
  });
});

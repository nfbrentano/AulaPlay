import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import type { GameDeck } from "@lousa-viva/contracts";
import { RoomEngine, type RoomTransport } from "../room-engine.js";

function makeDeck(questionCount = 5): GameDeck {
  return {
    deckId: "deck_rt",
    lessonId: "lsn_rt",
    contentHash: "b".repeat(64),
    title: "Aula Realtime",
    metadata: {
      subject: "Ciências",
      grade: "7º Ano EF",
      bnccCodes: ["EF07CI02"],
      extractionMode: "deterministic",
    },
    createdAt: "2026-11-26T13:00:00.000Z",
    questions: Array.from({ length: questionCount }, (_, idx) => ({
      id: `q${idx + 1}`,
      type: "multiple_choice" as const,
      prompt: `Pergunta ${idx + 1}?`,
      options: [
        { id: "A" as const, text: "Correta" },
        { id: "B" as const, text: "Errada B" },
        { id: "C" as const, text: "Errada C" },
        { id: "D" as const, text: "Errada D" },
      ],
      correctOptionId: "A" as const,
      explanation: `Justificativa ${idx + 1}`,
      timeLimitSeconds: 30 as const,
      points: 1000,
      confidence: "high" as const,
    })),
  };
}

function createHarness(options?: {
  now?: () => number;
  inactivityTtlMs?: number;
  finishedTtlMs?: number;
}) {
  const sent = new Map<string, string[]>();
  const closed = new Set<string>();

  const transport: RoomTransport = {
    send: (connectionId, serializedMessage) => {
      const list = sent.get(connectionId) ?? [];
      list.push(serializedMessage);
      sent.set(connectionId, list);
    },
    close: (connectionId) => {
      closed.add(connectionId);
    },
  };

  const engine = new RoomEngine({
    pin: "482910",
    transport,
    now: options?.now,
    inactivityTtlMs: options?.inactivityTtlMs,
    finishedTtlMs: options?.finishedTtlMs,
  });

  const getParsedMessages = (connectionId: string) =>
    (sent.get(connectionId) ?? []).map(
      (raw) => JSON.parse(raw) as Record<string, unknown>,
    );

  const getLastMessage = (connectionId: string) => {
    const list = getParsedMessages(connectionId);
    return list[list.length - 1];
  };

  return { engine, sent, closed, getParsedMessages, getLastMessage };
}

describe("RoomEngine (PartyKit authoritative realtime)", () => {
  it("CT01 & CT03: generates safe nicknames on join and rejects uninitialized/expired rooms", () => {
    const { engine, getLastMessage } = createHarness();

    // Uninitialized room returns ROOM_CLOSED
    engine.handleRawMessage(
      "conn_early",
      JSON.stringify({ type: "STUDENT_JOIN" }),
    );
    expect(getLastMessage("conn_early")?.type).toBe("ROOM_CLOSED");

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(3),
      }),
    );

    engine.handleRawMessage("s1", JSON.stringify({ type: "STUDENT_JOIN" }));
    const welcome = getLastMessage("s1");
    expect(welcome?.type).toBe("STUDENT_WELCOME");
    expect(typeof welcome?.nickname).toBe("string");
    expect((welcome?.nickname as string).length).toBeGreaterThan(3);

    const hostSync = getLastMessage("host_1") as { players?: unknown[] };
    expect(hostSync.players).toHaveLength(1);
  });

  it("CT04: blocks profane custom nicknames and disconnects kicked players immediately", () => {
    const { engine, closed, getLastMessage } = createHarness();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(2),
        settings: {
          safeNicknamesOnly: false,
          mirrorOptionText: true,
          maxPlayers: 60,
        },
      }),
    );

    // Profane nickname rejected
    engine.handleRawMessage(
      "bad_conn",
      JSON.stringify({ type: "STUDENT_JOIN", nickname: "1d10t4" }),
    );
    expect(getLastMessage("bad_conn")).toMatchObject({
      type: "ERROR",
      code: "INVALID_NICKNAME",
    });

    // Valid student joins, then is kicked by host
    engine.handleRawMessage(
      "good_conn",
      JSON.stringify({ type: "STUDENT_JOIN", nickname: "Turma 7A" }),
    );
    const welcome = getLastMessage("good_conn") as { playerId: string };
    expect(welcome.playerId).toBeTruthy();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_KICK_PLAYER",
        hostToken: "host_secret",
        playerId: welcome.playerId,
      }),
    );

    expect(getLastMessage("good_conn")?.type).toBe("KICKED");
    expect(closed.has("good_conn")).toBe(true);
  });

  it("CT05 & CT06: runs synchronized round, strips correctOptionId from student frames before reveal, and gives individual feedback", () => {
    const { engine, getParsedMessages, getLastMessage } = createHarness();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(2),
      }),
    );

    engine.handleRawMessage("s1", JSON.stringify({ type: "STUDENT_JOIN" }));
    engine.handleRawMessage("s2", JSON.stringify({ type: "STUDENT_JOIN" }));
    const s1Token = (getLastMessage("s1") as { playerToken: string }).playerToken;
    const s2Token = (getLastMessage("s2") as { playerToken: string }).playerToken;

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );

    // Anti-cheat inspection: no student frame before reveal contains correctOptionId
    const preRevealFrames = [
      ...getParsedMessages("s1"),
      ...getParsedMessages("s2"),
    ];
    for (const frame of preRevealFrames) {
      expect(JSON.stringify(frame)).not.toContain("correctOptionId");
    }

    // s1 answers A (correct), s2 answers B (wrong)
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1Token,
        questionId: "q1",
        optionId: "A",
      }),
    );
    engine.handleRawMessage(
      "s2",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s2Token,
        questionId: "q1",
        optionId: "B",
      }),
    );

    const hostAfterAnswers = getLastMessage("host_1") as {
      answeredCount: number;
    };
    expect(hostAfterAnswers.answeredCount).toBe(2);

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
    );

    expect(getLastMessage("s1")).toMatchObject({
      type: "ANSWER_REVEALED",
      isCorrect: true,
      correctOptionId: "A",
    });
    expect(
      (getLastMessage("s1") as { pointsEarned: number }).pointsEarned,
    ).toBeGreaterThanOrEqual(1000);

    expect(getLastMessage("s2")).toMatchObject({
      type: "ANSWER_REVEALED",
      isCorrect: false,
      pointsEarned: 0,
      correctOptionId: "A",
    });
  });

  it("CT07: ignores duplicate submissions and late answers past server deadline", () => {
    let clockMs = 10_000;
    const { engine, getParsedMessages, getLastMessage } = createHarness({
      now: () => clockMs,
    });

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(2),
      }),
    );

    engine.handleRawMessage("s1", JSON.stringify({ type: "STUDENT_JOIN" }));
    engine.handleRawMessage("s2", JSON.stringify({ type: "STUDENT_JOIN" }));
    const s1Token = (getLastMessage("s1") as { playerToken: string }).playerToken;
    const s2Token = (getLastMessage("s2") as { playerToken: string }).playerToken;

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );

    // s1 sends twice: 1st accepted (B), 2nd ignored (A)
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1Token,
        questionId: "q1",
        optionId: "B",
      }),
    );
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1Token,
        questionId: "q1",
        optionId: "A",
      }),
    );

    const acceptedForS1 = getParsedMessages("s1").filter(
      (m) => m.type === "ANSWER_ACCEPTED",
    );
    expect(acceptedForS1).toHaveLength(1);
    expect(acceptedForS1[0]?.optionId).toBe("B");

    // Advance server clock beyond 30s limit -> s2's late answer is rejected
    clockMs += 31_000;
    engine.handleRawMessage(
      "s2",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s2Token,
        questionId: "q1",
        optionId: "A",
      }),
    );

    const acceptedForS2 = getParsedMessages("s2").filter(
      (m) => m.type === "ANSWER_ACCEPTED",
    );
    expect(acceptedForS2).toHaveLength(0);
  });

  it("CT08: restores nickname, score, and active question on reconnect with playerToken", () => {
    const { engine, getLastMessage } = createHarness();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(2),
      }),
    );

    engine.handleRawMessage("s1_old", JSON.stringify({ type: "STUDENT_JOIN" }));
    const welcome1 = getLastMessage("s1_old") as {
      playerId: string;
      playerToken: string;
      nickname: string;
    };

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "s1_old",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: welcome1.playerToken,
        questionId: "q1",
        optionId: "A",
      }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );

    // Simulate network drop and reconnect from a new socket with same playerToken
    engine.handleDisconnect("s1_old");
    engine.handleRawMessage(
      "s1_new",
      JSON.stringify({
        type: "STUDENT_JOIN",
        playerToken: welcome1.playerToken,
      }),
    );

    const recovered = getLastMessage("s1_new") as {
      playerId: string;
      nickname: string;
      score: number;
      phase: string;
      currentQuestion?: { id: string };
    };
    expect(recovered.playerId).toBe(welcome1.playerId);
    expect(recovered.nickname).toBe(welcome1.nickname);
    expect(recovered.score).toBeGreaterThanOrEqual(1000);
    expect(recovered.phase).toBe("QUESTION_ACTIVE");
    expect(recovered.currentQuestion?.id).toBe("q2");
  });

  it("CT09: clears memory and closes room automatically after expiration TTL", () => {
    let clockMs = 1_000;
    const { engine, getLastMessage } = createHarness({
      now: () => clockMs,
      finishedTtlMs: 2_000,
    });

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_1",
        gameDeck: makeDeck(1),
      }),
    );
    engine.handleRawMessage("s1", JSON.stringify({ type: "STUDENT_JOIN" }));
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );

    expect(getLastMessage("host_1")?.phase).toBe("FINISHED");

    // Advance past 2s TTL
    clockMs += 2_500;
    expect(engine.isExpired()).toBe(true);
    engine.handleRawMessage("late_conn", JSON.stringify({ type: "STUDENT_JOIN" }));
    expect(engine.isClosed()).toBe(true);
    expect(engine.getPlayerCount()).toBe(0);
    expect(getLastMessage("late_conn")?.type).toBe("ROOM_CLOSED");
  });

  it("CT10: handles 50 simultaneous students across 5 rounds with 100% delivery and P95 < 300ms", () => {
    const { engine, getLastMessage } = createHarness();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_load",
        gameDeck: makeDeck(5),
      }),
    );

    const playerTokens: string[] = [];
    for (let i = 0; i < 50; i += 1) {
      const connId = `student_${i}`;
      engine.handleRawMessage(connId, JSON.stringify({ type: "STUDENT_JOIN" }));
      const welcome = getLastMessage(connId) as { playerToken: string };
      playerTokens.push(welcome.playerToken);
    }
    expect(engine.getPlayerCount()).toBe(50);

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );

    const latenciesMs: number[] = [];

    for (let qIdx = 0; qIdx < 5; qIdx += 1) {
      const questionId = `q${qIdx + 1}`;
      for (let i = 0; i < 50; i += 1) {
        const t0 = performance.now();
        engine.handleRawMessage(
          `student_${i}`,
          JSON.stringify({
            type: "STUDENT_SUBMIT_ANSWER",
            playerToken: playerTokens[i]!,
            questionId,
            optionId: i % 2 === 0 ? "A" : "B",
          }),
        );
        latenciesMs.push(performance.now() - t0);
      }

      const syncBeforeReveal = getLastMessage("host_1") as {
        answeredCount: number;
      };
      expect(syncBeforeReveal.answeredCount).toBe(50);

      engine.handleRawMessage(
        "host_1",
        JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
      );
      engine.handleRawMessage(
        "host_1",
        JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
      );
      if (qIdx < 4) {
        engine.handleRawMessage(
          "host_1",
          JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
        );
      }
    }

    const finalSync = getLastMessage("host_1") as {
      phase: string;
      summary?: { totalParticipants: number; overallAccuracy: number };
    };
    expect(finalSync.phase).toBe("FINISHED");
    expect(finalSync.summary?.totalParticipants).toBe(50);
    expect(finalSync.summary?.overallAccuracy).toBe(50);

    latenciesMs.sort((a, b) => a - b);
    const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)]!;
    expect(p95).toBeLessThan(300);
  });

  it("RF01 (CA02): HOST_STATE_SYNC includes exact 2 options for true_false and 4 options for multiple_choice", () => {
    const { engine, getLastMessage } = createHarness();
    const mixedDeck: GameDeck = {
      ...makeDeck(1),
      questions: [
        {
          id: "q_tf",
          type: "true_false",
          prompt: "A Terra gira em torno do Sol.",
          options: [
            { id: "A", text: "Verdadeiro" },
            { id: "B", text: "Falso" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 20,
          points: 1000,
          confidence: "high",
        },
        makeDeck(1).questions[0]!,
      ],
    };

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_tf",
        gameDeck: mixedDeck,
      }),
    );

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );
    const firstSync = getLastMessage("host_1") as {
      phase: string;
      currentQuestion?: {
        id: string;
        type: string;
        options?: Array<{ id: string; text: string }>;
      };
    };
    expect(firstSync.phase).toBe("QUESTION_ACTIVE");
    expect(firstSync.currentQuestion?.options).toHaveLength(2);
    expect(firstSync.currentQuestion?.options?.map((o) => o.id)).toEqual(["A", "B"]);

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );

    const secondSync = getLastMessage("host_1") as {
      phase: string;
      currentQuestion?: {
        id: string;
        options?: Array<{ id: string; text: string }>;
      };
    };
    expect(secondSync.phase).toBe("QUESTION_ACTIVE");
    expect(secondSync.currentQuestion?.options).toHaveLength(4);
    expect(secondSync.currentQuestion?.options?.map((o) => o.id)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
  });

  it("CA03/CA04/CA05/CA06: STUDENT_LEAVE keeps game running for remaining players, auto-finishes if all leave, and HOST_END_GAME closes room with partial summary", () => {
    const { engine, getLastMessage } = createHarness();

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_exit",
        gameDeck: makeDeck(3),
      }),
    );

    engine.handleRawMessage("conn_a", JSON.stringify({ type: "STUDENT_JOIN" }));
    const tokenA = (getLastMessage("conn_a") as { playerToken: string })
      .playerToken;
    engine.handleRawMessage("conn_b", JSON.stringify({ type: "STUDENT_JOIN" }));
    const tokenB = (getLastMessage("conn_b") as { playerToken: string })
      .playerToken;
    engine.handleRawMessage("conn_c", JSON.stringify({ type: "STUDENT_JOIN" }));
    const tokenC = (getLastMessage("conn_c") as { playerToken: string })
      .playerToken;

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );

    // Student A and B answer Q1 before A leaves
    engine.handleRawMessage(
      "conn_a",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: tokenA,
        questionId: "q1",
        optionId: "A",
      }),
    );
    engine.handleRawMessage(
      "conn_b",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: tokenB,
        questionId: "q1",
        optionId: "A",
      }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_REVEAL_ANSWER", hostToken: "host_secret" }),
    );

    // Student A voluntarily leaves -> removed from active players list, B and C continue
    engine.handleRawMessage(
      "conn_a",
      JSON.stringify({ type: "STUDENT_LEAVE", playerToken: tokenA }),
    );
    const hostAfterALeaves = getLastMessage("host_1") as {
      phase: string;
      players: Array<{ playerId: string }>;
    };
    expect(hostAfterALeaves.phase).toBe("REVEAL_ANSWER");
    expect(hostAfterALeaves.players).toHaveLength(2);

    // Host ends match early while B and C are still playing
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_END_GAME", hostToken: "host_secret" }),
    );
    const hostFinished = getLastMessage("host_1") as {
      phase: string;
      summary?: { totalParticipants: number; questionStats: unknown[] };
    };
    expect(hostFinished.phase).toBe("FINISHED");
    expect(hostFinished.summary?.totalParticipants).toBe(3);
    expect(hostFinished.summary?.questionStats).toHaveLength(3);
    expect((getLastMessage("conn_b") as { type: string }).type).toBe(
      "GAME_FINISHED",
    );
    expect((getLastMessage("conn_c") as { type: string }).type).toBe(
      "GAME_FINISHED",
    );

    // Second scenario: all remaining students leave -> room auto-finishes
    const { engine: engine2, getLastMessage: getLast2 } = createHarness();
    engine2.handleRawMessage(
      "host_2",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_all_leave",
        gameDeck: makeDeck(2),
      }),
    );
    engine2.handleRawMessage("conn_1", JSON.stringify({ type: "STUDENT_JOIN" }));
    const t1 = (getLast2("conn_1") as { playerToken: string }).playerToken;
    engine2.handleRawMessage(
      "host_2",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );
    engine2.handleRawMessage(
      "conn_1",
      JSON.stringify({ type: "STUDENT_LEAVE", playerToken: t1 }),
    );
    const sync2 = getLast2("host_2") as {
      phase: string;
      players: unknown[];
    };
    expect(sync2.phase).toBe("FINISHED");
    expect(sync2.players).toHaveLength(0);
    void tokenC;
  });

  it("revela automaticamente quando todos os alunos ativos responderam, saíram ou foram removidos", () => {
    const { engine, getLastMessage } = createHarness();
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_INIT_ROOM",
        hostToken: "host_secret",
        sessionId: "sess_auto_reveal",
        gameDeck: makeDeck(3),
      }),
    );
    engine.handleRawMessage("s1", JSON.stringify({ type: "STUDENT_JOIN" }));
    engine.handleRawMessage("s2", JSON.stringify({ type: "STUDENT_JOIN" }));
    const s1 = getLastMessage("s1") as { playerId: string; playerToken: string };
    const s2 = getLastMessage("s2") as { playerId: string; playerToken: string };

    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_START_GAME", hostToken: "host_secret" }),
    );

    // 1 of 2 answers -> stays QUESTION_ACTIVE
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1.playerToken,
        questionId: "q1",
        optionId: "A",
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "QUESTION_ACTIVE",
    );

    // 2 of 2 answers -> immediately transitions to REVEAL_ANSWER
    engine.handleRawMessage(
      "s2",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s2.playerToken,
        questionId: "q1",
        optionId: "B",
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "REVEAL_ANSWER",
    );
    expect((getLastMessage("s1") as { type: string }).type).toBe(
      "ANSWER_REVEALED",
    );
    expect((getLastMessage("s2") as { type: string }).type).toBe(
      "ANSWER_REVEALED",
    );

    // Move to Q2; s1 answers and s2 leaves -> reveals immediately
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1.playerToken,
        questionId: "q2",
        optionId: "A",
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "QUESTION_ACTIVE",
    );
    engine.handleRawMessage(
      "s2",
      JSON.stringify({
        type: "STUDENT_LEAVE",
        playerToken: s2.playerToken,
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "REVEAL_ANSWER",
    );

    // Join s3 on Q3; s1 answers and host kicks s3 -> reveals immediately
    engine.handleRawMessage("s3", JSON.stringify({ type: "STUDENT_JOIN" }));
    const s3 = getLastMessage("s3") as { playerId: string };
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({ type: "HOST_NEXT_STEP", hostToken: "host_secret" }),
    );
    engine.handleRawMessage(
      "s1",
      JSON.stringify({
        type: "STUDENT_SUBMIT_ANSWER",
        playerToken: s1.playerToken,
        questionId: "q3",
        optionId: "A",
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "QUESTION_ACTIVE",
    );
    engine.handleRawMessage(
      "host_1",
      JSON.stringify({
        type: "HOST_KICK_PLAYER",
        hostToken: "host_secret",
        playerId: s3.playerId,
      }),
    );
    expect((getLastMessage("host_1") as { phase: string }).phase).toBe(
      "REVEAL_ANSWER",
    );
  });
});

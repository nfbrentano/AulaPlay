import { describe, expect, it } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";
import {
  buildGameSessionSummary,
  canDeleteQuestion,
  canDisableQuestion,
  createInitialMatchState,
  gameReducer,
  getActiveQuestions,
  getCollectiveSelectedOption,
  getCurrentQuestion,
  mapArenaKeyToCommand,
  resetMatchStateToLobby,
} from "@/lib/game-engine";
import {
  loadMatchState,
  loadMatchSummary,
  MAX_LOCAL_STORED_AGE_MS,
  MAX_LOCAL_STORED_SESSIONS,
  pruneLocalMatchStorage,
  saveMatchState,
  saveMatchSummary,
} from "@/lib/match-storage";

function createTestSession(): PublicGameSession {
  const now = "2026-11-25T18:00:00.000Z";
  const expires = "2026-11-26T18:00:00.000Z";
  return {
    sessionId: "sess_test_arena",
    source: "demo",
    returnUrl: "https://beta.e-stacy.com.br/aula/1",
    createdAt: now,
    expiresAt: expires,
    gameDeck: {
      deckId: "deck_test",
      lessonId: "lsn_test",
      contentHash: "a".repeat(64),
      title: "Sistema Solar",
      metadata: {
        subject: "Ciências",
        grade: "6º Ano EF",
        bnccCodes: ["EF06CI05"],
        extractionMode: "deterministic",
      },
      createdAt: now,
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual é o Planeta Vermelho?",
          options: [
            { id: "A", text: "Vênus" },
            { id: "B", text: "Marte" },
            { id: "C", text: "Saturno" },
            { id: "D", text: "Netuno" },
          ],
          correctOptionId: "B",
          explanation: "O óxido de ferro dá a coloração avermelhada a Marte.",
          bnccCode: "EF06CI05",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
        {
          id: "q2",
          type: "multiple_choice",
          prompt: "Qual é o maior planeta?",
          options: [
            { id: "A", text: "Terra" },
            { id: "B", text: "Marte" },
            { id: "C", text: "Saturno" },
            { id: "D", text: "Júpiter" },
          ],
          correctOptionId: "D",
          explanation: "Júpiter é o maior gigante gasoso do Sistema Solar.",
          bnccCode: "EF06CI05",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "needs_review",
        },
      ],
    },
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("Lobby & Arena FSM Engine", () => {
  it("CT01: initializes Lobby with Teams Board mode, 4 default teams, zeroed score and 1-click start", () => {
    const initial = createInitialMatchState(createTestSession());
    expect(initial.mode).toBe("teams_board");
    expect(initial.dynamic).toBe("team_battle");
    expect(initial.teams).toHaveLength(4);
    expect(initial.teams.every((t) => t.score === 0)).toBe(true);

    const started = gameReducer(initial, { type: "START_GAME", nowMs: 1000 });
    expect(started.phase).toBe("QUESTION_ACTIVE");
    expect(started.currentQuestionIndex).toBe(0);
    expect(started.timeLeftSeconds).toBe(30);
  });

  it("CT02 & CA10: edits questions in drawer and prevents disabling the last active question", () => {
    let state = createInitialMatchState(createTestSession());

    state = gameReducer(state, {
      type: "UPDATE_QUESTION",
      questionId: "q1",
      patch: { prompt: "Enunciado editado na revisão", timeLimitSeconds: 45 },
    });
    expect(state.questions[0]?.prompt).toBe("Enunciado editado na revisão");
    expect(state.questions[0]?.timeLimitSeconds).toBe(45);

    // Disable q2 -> leaves 1 active (q1)
    expect(canDisableQuestion(state.questions, "q2")).toBe(true);
    state = gameReducer(state, {
      type: "TOGGLE_QUESTION_ENABLED",
      questionId: "q2",
    });
    expect(getActiveQuestions(state.questions)).toHaveLength(1);

    // Attempting to disable last active question (q1) must be blocked
    expect(canDisableQuestion(state.questions, "q1")).toBe(false);
    state = gameReducer(state, {
      type: "TOGGLE_QUESTION_ENABLED",
      questionId: "q1",
    });
    expect(getActiveQuestions(state.questions)).toHaveLength(1);

    const started = gameReducer(state, { type: "START_GAME", nowMs: 1000 });
    expect(started.timeLeftSeconds).toBe(45);
  });

  it("CT03: runs complete FSM flow, scores correctly, preserves explanation and produces GameSessionSummary", () => {
    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Q1: team_1 hits B, team_2 misses A
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_2",
      optionId: "A",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });

    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.teams[0]?.score).toBe(1000);
    expect(state.teams[1]?.score).toBe(0);
    expect(getCurrentQuestion(state)?.explanation).toContain("Marte");

    // Advance -> SCOREBOARD -> Q2
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("SCOREBOARD");
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.currentQuestionIndex).toBe(1);

    // Q2: team_1 hits D
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "D",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });

    expect(state.phase).toBe("FINISHED");
    const summary = buildGameSessionSummary(state, new Date(121_000));
    expect(summary.teamRankings?.[0]?.teamName).toBe("Equipe Azul");
    expect(summary.teamRankings?.[0]?.score).toBe(2000);
    expect(summary.questionStats).toHaveLength(2);
  });

  it("CT04: applies 50/50 (keeps correct + 1 wrong) and 2x Points once per team", () => {
    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, { type: "START_GAME", nowMs: 1000 });

    // Activate 50/50 and 2x for team_1 on Q1 (correct is B)
    state = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_5050",
      teamId: "team_1",
    });
    expect(state.eliminatedOptionIds).toHaveLength(2);
    expect(state.eliminatedOptionIds).not.toContain("B");

    state = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_2X",
      teamId: "team_1",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });

    expect(state.teams[0]?.score).toBe(2000);
    expect(state.teams[0]?.used5050).toBe(true);
    expect(state.teams[0]?.used2x).toBe(true);

    // Move to Q2 and verify wildcards cannot be reused
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    const beforeReuse = state;
    state = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_5050",
      teamId: "team_1",
    });
    state = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_2X",
      teamId: "team_1",
    });
    expect(state.eliminatedOptionIds).toEqual(beforeReuse.eliminatedOptionIds);
    expect(state.doublePointsTeamIds).toEqual([]);
  });

  it("CT06: maps keyboard shortcuts 1-4, Space, ArrowRight, M, F", () => {
    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, { type: "START_GAME", nowMs: 1000 });

    expect(mapArenaKeyToCommand("1", state)).toEqual({
      kind: "SELECT_OPTION",
      optionId: "A",
    });
    // Space pauses when no selections exist yet
    expect(mapArenaKeyToCommand(" ", state)).toEqual({ kind: "TOGGLE_PAUSE" });

    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    // Space reveals once an option is marked
    expect(mapArenaKeyToCommand(" ", state)).toEqual({ kind: "REVEAL_ANSWER" });

    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    expect(mapArenaKeyToCommand("ArrowRight", state)).toEqual({
      kind: "ADVANCE_STEP",
    });
    expect(mapArenaKeyToCommand("m", state)).toEqual({ kind: "TOGGLE_MUTE" });
    expect(mapArenaKeyToCommand("f", state)).toEqual({
      kind: "TOGGLE_FULLSCREEN",
    });
  });

  it("CT07: persists and restores match state and final summary across offline reloads", () => {
    const storages = {
      session: createMemoryStorage(),
      local: createMemoryStorage(),
    };

    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, { type: "START_GAME", nowMs: 1000 });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });

    saveMatchState(state, storages);
    const restored = loadMatchState(state.sessionId, storages);
    expect(restored?.phase).toBe("REVEAL_ANSWER");
    expect(restored?.teams[0]?.score).toBe(1000);

    const summary = buildGameSessionSummary(state);
    saveMatchSummary(summary, storages);
    const restoredSummary = loadMatchSummary(state.sessionId, storages);
    expect(restoredSummary?.lessonTitle).toBe("Sistema Solar");
  });

  it("CT08: runs collective_challenge with a single class answer, skips team SCOREBOARD, and omits teamRankings", () => {
    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "collective_challenge",
    });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Even if options are selected multiple times or with different teamIds, only 1 collective selection exists
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_2",
      optionId: "A",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_3",
      optionId: "B",
    });

    expect(Object.keys(state.selections)).toHaveLength(1);
    expect(getCollectiveSelectedOption(state)).toBe("B");

    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.questionRecords[0]?.totalAnswers).toBe(1);
    expect(state.questionRecords[0]?.correctAnswers).toBe(1);

    // ADVANCE_STEP must skip SCOREBOARD and move straight to Q2
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.currentQuestionIndex).toBe(1);
    expect(state.selections).toEqual({});

    // Answer Q2 correctly and finish
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "D",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });

    expect(state.phase).toBe("FINISHED");
    const summary = buildGameSessionSummary(state, new Date(61_000));
    expect(summary.dynamic).toBe("collective_challenge");
    expect(summary.totalParticipants).toBe(1);
    expect(summary.teamRankings).toBeUndefined();
    expect(summary.overallAccuracy).toBe(100);
  });

  it("CT07-fix: prunes localStorage via LRU/TTL (<= 15 recent sessions) and resets offline replay state to LOBBY preserving dynamic", () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const storages = { session, local };

    // Save 20 distinct sessions -> only the 15 most recent remain in localStorage
    for (let i = 1; i <= 20; i += 1) {
      const base = createTestSession();
      base.sessionId = `sess_lru_${i}`;
      const match = createInitialMatchState(base);
      saveMatchState(match, storages);
    }

    expect(local.getItem("lousa:match:sess_lru_1")).toBeNull();
    expect(local.getItem("lousa:match:sess_lru_5")).toBeNull();
    expect(local.getItem("lousa:match:sess_lru_6")).not.toBeNull();
    expect(local.getItem("lousa:match:sess_lru_20")).not.toBeNull();

    let storedMatchKeys = 0;
    for (let i = 0; i < local.length; i += 1) {
      if (local.key(i)?.startsWith("lousa:match:")) {
        storedMatchKeys += 1;
      }
    }
    expect(storedMatchKeys).toBeLessThanOrEqual(MAX_LOCAL_STORED_SESSIONS);

    // Expire all entries beyond 7 days via TTL pruning
    const futureNow = Date.now() + MAX_LOCAL_STORED_AGE_MS + 60_000;
    pruneLocalMatchStorage(local, "sess_lru_20", futureNow);
    expect(local.getItem("lousa:match:sess_lru_6")).toBeNull();
    expect(local.getItem("lousa:match:sess_lru_20")).not.toBeNull();

    // Offline replay reset preserves dynamic & edited questions while returning to LOBBY
    let finished = createInitialMatchState(createTestSession());
    finished = gameReducer(finished, {
      type: "SET_DYNAMIC",
      dynamic: "collective_challenge",
    });
    finished = gameReducer(finished, {
      type: "UPDATE_QUESTION",
      questionId: "q1",
      patch: { prompt: "Pergunta editada pelo professor" },
    });
    finished = gameReducer(finished, { type: "START_GAME", nowMs: 1_000 });
    finished = gameReducer(finished, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    finished = gameReducer(finished, { type: "REVEAL_ANSWER" });
    finished = gameReducer(finished, { type: "ADVANCE_STEP" });
    finished = gameReducer(finished, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "D",
    });
    finished = gameReducer(finished, { type: "REVEAL_ANSWER" });
    finished = gameReducer(finished, { type: "ADVANCE_STEP" });
    expect(finished.phase).toBe("FINISHED");

    const replayed = resetMatchStateToLobby(finished);
    expect(replayed.phase).toBe("LOBBY");
    expect(replayed.dynamic).toBe("collective_challenge");
    expect(replayed.questions[0]?.prompt).toBe("Pergunta editada pelo professor");
    expect(replayed.questionRecords).toEqual([]);
    expect(replayed.selections).toEqual({});
    expect(replayed.teams.every((t) => t.score === 0 && !t.used5050 && !t.used2x)).toBe(true);
  });

  it("CT03 (RF03): supports ADD_QUESTION, DUPLICATE_QUESTION, DELETE_QUESTION and protects the last active question", () => {
    let state = createInitialMatchState(createTestSession());
    expect(state.questions).toHaveLength(2);

    state = gameReducer(state, { type: "ADD_QUESTION" });
    expect(state.questions).toHaveLength(3);
    expect(state.questions[2]?.enabled).toBe(true);

    state = gameReducer(state, {
      type: "DUPLICATE_QUESTION",
      questionId: "q1",
    });
    expect(state.questions).toHaveLength(4);
    expect(state.questions[1]?.prompt).toContain("(Cópia)");

    state = gameReducer(state, {
      type: "UPDATE_QUESTION",
      questionId: "q1",
      patch: {
        explanation: "Explicação atualizada",
        bnccCode: "EF06CI05",
      },
    });
    expect(state.questions[0]?.explanation).toBe("Explicação atualizada");
    expect(state.questions[0]?.bnccCode).toBe("EF06CI05");

    // Delete until only 1 active question remains
    for (const extra of state.questions.slice(1)) {
      state = gameReducer(state, {
        type: "DELETE_QUESTION",
        questionId: extra.id,
      });
    }
    expect(state.questions).toHaveLength(1);
    expect(canDeleteQuestion(state.questions, "q1")).toBe(false);

    // Deleting last active question must be ignored cleanly
    const blocked = gameReducer(state, {
      type: "DELETE_QUESTION",
      questionId: "q1",
    });
    expect(blocked.questions).toHaveLength(1);
  });

  it("CT05 (RF05): Arena CLEAR_SELECTION, ADD_TIME (+15s), and PICK_RANDOM_TEAM work accurately", () => {
    let state = createInitialMatchState(createTestSession());
    state = gameReducer(state, { type: "SET_TURN_MODE", turnMode: "turn_based" });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    const initialTeam = state.activeTeamId;
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: initialTeam,
      optionId: "A",
    });
    expect(state.selections[initialTeam]).toBe("A");

    state = gameReducer(state, {
      type: "CLEAR_SELECTION",
      teamId: initialTeam,
    });
    expect(state.selections[initialTeam]).toBeUndefined();

    const baseTime = state.timeLeftSeconds;
    state = gameReducer(state, { type: "ADD_TIME", seconds: 15 });
    expect(state.timeLeftSeconds).toBe(baseTime + 15);

    // Clamped at 180s max
    for (let i = 0; i < 15; i += 1) {
      state = gameReducer(state, { type: "ADD_TIME", seconds: 15 });
    }
    expect(state.timeLeftSeconds).toBe(180);

    // PICK_RANDOM_TEAM picks a different team when >= 2 teams exist and turn_based scores that picked team
    state = gameReducer(state, {
      type: "PICK_RANDOM_TEAM",
      seedRandom: () => 0.1,
    });
    expect(state.activeTeamId).not.toBe(initialTeam);
    const pickedTeam = state.activeTeamId;
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: pickedTeam,
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    const scoredTeam = state.teams.find((t) => t.id === pickedTeam);
    expect(scoredTeam?.score).toBe(1000);
  });
});

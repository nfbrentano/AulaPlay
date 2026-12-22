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
  type MatchState,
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

function createMultiQuestionSession(count: number): PublicGameSession {
  const base = createTestSession();
  const questions = Array.from({ length: count }, (_, idx) => ({
    id: `q${idx + 1}`,
    type: "multiple_choice" as const,
    prompt: `Pergunta ${idx + 1}`,
    options: [
      { id: "A" as const, text: "Errada A" },
      { id: "B" as const, text: "Correta B" },
      { id: "C" as const, text: "Errada C" },
      { id: "D" as const, text: "Errada D" },
    ],
    correctOptionId: "B" as const,
    explanation: `Explicação ${idx + 1}`,
    bnccCode: "EF06CI05",
    timeLimitSeconds: 30 as const,
    points: 1000,
    confidence: "high" as const,
  }));
  return {
    ...base,
    gameDeck: {
      ...base.gameDeck,
      questions,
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

describe("Cabo de Guerra (tug_of_war) FSM Engine", () => {

  it("CT01: configures 2 teams and resets tugOfWar state when switching dynamics", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    expect(state.teams).toHaveLength(4);

    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "tug_of_war" });
    expect(state.dynamic).toBe("tug_of_war");
    expect(state.teams).toHaveLength(2);
    expect(state.tugOfWar.position).toBe(0);
    expect(state.tugOfWar.targetPulls).toBe(5);

    // SET_TEAM_COUNT cannot expand beyond 2 in tug_of_war
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 5 });
    expect(state.teams).toHaveLength(2);

    // Switching back to team_battle preserves valid state
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "team_battle" });
    expect(state.dynamic).toBe("team_battle");
    expect(state.activeTeamId).toBe("team_1");
  });

  it("CT02: immediate pull on first correct answer locks opponent and skips SCOREBOARD", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "tug_of_war" });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // team_1 answers correctly first -> immediate reveal, position = -1
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_1",
      optionId: "B",
    });
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.tugOfWar.position).toBe(-1);
    expect(state.tugOfWar.lastWinnerTeamId).toBe("team_1");
    expect(state.tugOfWar.lastOutcome).toBe("pull");
    expect(state.teams[0]?.score).toBe(1000);

    // Opponent cannot answer or score during REVEAL_ANSWER
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_2",
      optionId: "B",
    });
    expect(state.teams[1]?.score).toBe(0);
    expect(state.tugOfWar.position).toBe(-1);

    // ADVANCE_STEP skips SCOREBOARD and goes straight to Q2
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.currentQuestionIndex).toBe(1);
    expect(state.tugOfWar.lockedTeamIds).toEqual([]);
  });

  it("CT03: wrong answer locks only that team; both wrong or timeout reveal without moving rope", () => {
    let state = createInitialMatchState(createMultiQuestionSession(4));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "tug_of_war" });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // team_1 misses -> locked, stays QUESTION_ACTIVE, team_2 can still win
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_1",
      optionId: "A",
    });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.tugOfWar.lockedTeamIds).toEqual(["team_1"]);

    // Blocked team_1 cannot change answer
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_1",
      optionId: "B",
    });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.tugOfWar.position).toBe(0);

    // team_2 answers right -> pulls to +1
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_2",
      optionId: "B",
    });
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.tugOfWar.position).toBe(1);
    expect(state.questionRecords[0]?.totalAnswers).toBe(2);
    expect(state.questionRecords[0]?.correctAnswers).toBe(1);

    // Q2: both teams miss -> REVEAL_ANSWER with position unchanged (+1)
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_1",
      optionId: "C",
    });
    state = gameReducer(state, {
      type: "TUG_OF_WAR_ANSWER",
      teamId: "team_2",
      optionId: "D",
    });
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.tugOfWar.position).toBe(1);
    expect(state.tugOfWar.lastOutcome).toBe("both_wrong");
    expect(state.questionRecords[1]?.correctAnswers).toBe(0);

    // Q3: timer hits 0 -> timeout reveal without moving rope
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    for (let i = 0; i < 30; i += 1) {
      state = gameReducer(state, { type: "TICK_TIMER" });
    }
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.tugOfWar.position).toBe(1);
    expect(state.tugOfWar.lastOutcome).toBe("timeout");
  });

  it("CT04: finishes immediately on knockout (±targetPulls) and decides winner by rope position at deck end", () => {
    // Scenario A: knockout at -3 in a 6-question deck
    let knockoutState = createInitialMatchState(createMultiQuestionSession(6));
    knockoutState = gameReducer(knockoutState, {
      type: "SET_DYNAMIC",
      dynamic: "tug_of_war",
    });
    knockoutState = gameReducer(knockoutState, {
      type: "SET_TUG_OF_WAR_TARGET",
      targetPulls: 3,
    });
    knockoutState = gameReducer(knockoutState, {
      type: "START_GAME",
      nowMs: 1_000,
    });

    for (let i = 0; i < 3; i += 1) {
      knockoutState = gameReducer(knockoutState, {
        type: "TUG_OF_WAR_ANSWER",
        teamId: "team_1",
        optionId: "B",
      });
      expect(knockoutState.phase).toBe("REVEAL_ANSWER");
      knockoutState = gameReducer(knockoutState, { type: "ADVANCE_STEP" });
    }

    expect(knockoutState.phase).toBe("FINISHED");
    expect(knockoutState.tugOfWar.position).toBe(-3);
    const knockoutSummary = buildGameSessionSummary(
      knockoutState,
      new Date(61_000),
    );
    expect(knockoutSummary.dynamic).toBe("tug_of_war");
    expect(knockoutSummary.teamRankings?.[0]?.teamName).toBe("Equipe Azul");
    expect(knockoutSummary.tugOfWar).toEqual({ position: -3, targetPulls: 3 });

    // Scenario B: 4-question deck ends with position = +1 -> team_2 wins
    let advantageState = createInitialMatchState(createMultiQuestionSession(4));
    advantageState = gameReducer(advantageState, {
      type: "SET_DYNAMIC",
      dynamic: "tug_of_war",
    });
    advantageState = gameReducer(advantageState, {
      type: "SET_TUG_OF_WAR_TARGET",
      targetPulls: 5,
    });
    advantageState = gameReducer(advantageState, {
      type: "START_GAME",
      nowMs: 1_000,
    });

    // Q1: team_2 pulls (+1), Q2: team_1 pulls (0), Q3: team_2 pulls (+1), Q4: both wrong (+1)
    const sequence: Array<Array<{ teamId: string; optionId: "A" | "B" }>> = [
      [{ teamId: "team_2", optionId: "B" }],
      [{ teamId: "team_1", optionId: "B" }],
      [{ teamId: "team_2", optionId: "B" }],
      [
        { teamId: "team_1", optionId: "A" },
        { teamId: "team_2", optionId: "A" },
      ],
    ];
    for (const round of sequence) {
      for (const move of round) {
        advantageState = gameReducer(advantageState, {
          type: "TUG_OF_WAR_ANSWER",
          ...move,
        });
      }
      advantageState = gameReducer(advantageState, { type: "ADVANCE_STEP" });
    }
    expect(advantageState.phase).toBe("FINISHED");
    expect(advantageState.tugOfWar.position).toBe(1);
    const advSummary = buildGameSessionSummary(
      advantageState,
      new Date(61_000),
    );
    expect(advSummary.teamRankings?.[0]?.teamName).toBe("Equipe Verde");
    expect(advSummary.teamRankings?.[0]?.rank).toBe(1);
    expect(advSummary.teamRankings?.[1]?.rank).toBe(2);

    // Scenario C: keyboard mapping for both teams (1-4 vs 7-0 / Q-W-E-R) and reset to lobby
    let keyState = createInitialMatchState(createMultiQuestionSession(4));
    keyState = gameReducer(keyState, {
      type: "SET_DYNAMIC",
      dynamic: "tug_of_war",
    });
    keyState = gameReducer(keyState, { type: "START_GAME", nowMs: 1_000 });
    expect(mapArenaKeyToCommand("2", keyState)).toEqual({
      kind: "SELECT_OPTION",
      optionId: "B",
      teamIndex: 0,
    });
    expect(mapArenaKeyToCommand("8", keyState)).toEqual({
      kind: "SELECT_OPTION",
      optionId: "B",
      teamIndex: 1,
    });
    expect(mapArenaKeyToCommand("w", keyState)).toEqual({
      kind: "SELECT_OPTION",
      optionId: "B",
      teamIndex: 1,
    });

    const reset = resetMatchStateToLobby(knockoutState);
    expect(reset.phase).toBe("LOBBY");
    expect(reset.dynamic).toBe("tug_of_war");
    expect(reset.tugOfWar.position).toBe(0);
    expect(reset.tugOfWar.targetPulls).toBe(3);
  });
});

describe("Jogo da Memória (memory_game) FSM Engine", () => {
  it("CT01: generates shuffled board with N pairs, restricts teams <= 2, and configures default pairs", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    expect(state.teams).toHaveLength(4);

    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "memory_game" });
    expect(state.dynamic).toBe("memory_game");
    expect(state.teams).toHaveLength(2);
    expect(state.memoryPairs).toBe(6);

    // Team count > 2 is clamped to 2; count 1 is allowed (Turma Toda)
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 5 });
    expect(state.teams).toHaveLength(2);
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 1 });
    expect(state.teams).toHaveLength(1);
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 2 });
    expect(state.teams).toHaveLength(2);

    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.memoryBoard).not.toBeNull();

    const board = state.memoryBoard!;
    expect(board.cards).toHaveLength(12);
    expect(board.flippedCardIds).toEqual([]);
    expect(board.matchedPairIds).toEqual([]);
    expect(board.hidePending).toBe(false);

    const pairFaces = new Map<string, string[]>();
    for (const card of board.cards) {
      expect(card.isFlipped).toBe(false);
      expect(card.isMatched).toBe(false);
      const list = pairFaces.get(card.pairId) ?? [];
      list.push(card.face);
      pairFaces.set(card.pairId, list);
    }
    expect(pairFaces.size).toBe(6);
    for (const faces of pairFaces.values()) {
      expect(faces.sort()).toEqual(["answer", "question"]);
    }
  });

  it("CT02 & CT03: matching pair scores and keeps turn; mismatch locks board until MEMORY_HIDE_CARDS and advances turn", () => {
    let state = createInitialMatchState(createMultiQuestionSession(4));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "memory_game" });
    state = gameReducer(state, { type: "SET_MEMORY_PAIRS", pairs: 4 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    const cards = state.memoryBoard!.cards;
    const firstCard = cards[0]!;
    const matchingCard = cards.find(
      (c) => c.pairId === firstCard.pairId && c.id !== firstCard.id,
    )!;
    const mismatchCard = cards.find((c) => c.pairId !== firstCard.pairId)!;

    // Mismatch scenario
    state = gameReducer(state, {
      type: "MEMORY_FLIP_CARD",
      cardId: firstCard.id,
    });
    expect(state.memoryBoard!.flippedCardIds).toEqual([firstCard.id]);

    state = gameReducer(state, {
      type: "MEMORY_FLIP_CARD",
      cardId: mismatchCard.id,
    });
    expect(state.memoryBoard!.hidePending).toBe(true);
    expect(state.memoryBoard!.currentTeamIndex).toBe(0);

    // Extra flips blocked while hidePending is true
    const blocked = gameReducer(state, {
      type: "MEMORY_FLIP_CARD",
      cardId: matchingCard.id,
    });
    expect(blocked).toBe(state);

    // Hide cards and advance to team 2
    state = gameReducer(state, { type: "MEMORY_HIDE_CARDS" });
    expect(state.memoryBoard!.hidePending).toBe(false);
    expect(state.memoryBoard!.flippedCardIds).toEqual([]);
    expect(state.memoryBoard!.currentTeamIndex).toBe(1);
    expect(state.memoryBoard!.cards.every((c) => !c.isFlipped)).toBe(true);

    // Match scenario for team 2
    state = gameReducer(state, {
      type: "MEMORY_FLIP_CARD",
      cardId: firstCard.id,
    });
    state = gameReducer(state, {
      type: "MEMORY_FLIP_CARD",
      cardId: matchingCard.id,
    });
    expect(state.memoryBoard!.matchedPairIds).toEqual([firstCard.pairId]);
    expect(state.teams[1]!.score).toBe(100);
    expect(state.teams[1]!.correctCount).toBe(1);
    expect(state.memoryBoard!.currentTeamIndex).toBe(1); // keeps same team
  });

  it("CT04 & CT05: completes game when all N pairs match, builds valid summary, and ignores quiz timer/keys", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "memory_game" });
    state = gameReducer(state, { type: "SET_MEMORY_PAIRS", pairs: 4 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Timer ticks, REVEAL_ANSWER, and 1-4 / Space keys do not corrupt memory_game
    const afterTick = gameReducer(state, { type: "TICK_TIMER" });
    expect(afterTick).toBe(state);
    const afterReveal = gameReducer(state, { type: "REVEAL_ANSWER" });
    expect(afterReveal).toBe(state);
    expect(mapArenaKeyToCommand("1", state)).toBeNull();
    expect(mapArenaKeyToCommand(" ", state)).toBeNull();
    expect(mapArenaKeyToCommand("m", state)).toEqual({ kind: "TOGGLE_MUTE" });

    const byPair = new Map<string, string[]>();
    for (const card of state.memoryBoard!.cards) {
      const ids = byPair.get(card.pairId) ?? [];
      ids.push(card.id);
      byPair.set(card.pairId, ids);
    }

    for (const [idA, idB] of byPair.values()) {
      state = gameReducer(state, { type: "MEMORY_FLIP_CARD", cardId: idA! });
      state = gameReducer(state, { type: "MEMORY_FLIP_CARD", cardId: idB! });
    }

    expect(state.phase).toBe("FINISHED");
    const summary = buildGameSessionSummary(state, new Date(46_000));
    expect(summary.dynamic).toBe("memory_game");
    expect(summary.questionStats).toHaveLength(4);
    expect(summary.overallAccuracy).toBe(100);
    expect(summary.teamRankings?.[0]?.correctCount).toBe(4);
    expect(summary.teamRankings?.[0]?.score).toBe(400);

    // Switching back to team_battle keeps >= 2 teams
    const backToLobby = resetMatchStateToLobby(state);
    const switched = gameReducer(backToLobby, {
      type: "SET_DYNAMIC",
      dynamic: "team_battle",
    });
    expect(switched.dynamic).toBe("team_battle");
    expect(switched.teams.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Gameshow Quiz (gameshow_quiz) FSM Engine", () => {
  it("CT01: initializes gameshow state on SET_DYNAMIC, allows 1..6 teams, and configures bonusInterval", () => {
    let state = createInitialMatchState(createMultiQuestionSession(5));
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "gameshow_quiz",
    });
    expect(state.dynamic).toBe("gameshow_quiz");
    expect(state.gameshow.bonusInterval).toBe(3);
    expect(state.gameshow.pendingBonusRound).toBe(false);
    expect(state.gameshow.bonusCards).toEqual([]);

    // Allows 1..6 teams
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 1 });
    expect(state.teams).toHaveLength(1);
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 6 });
    expect(state.teams).toHaveLength(6);

    // Supports bonusInterval 5 or 3
    state = gameReducer(state, {
      type: "SET_GAMESHOW_BONUS_INTERVAL",
      bonusInterval: 5,
    });
    expect(state.gameshow.bonusInterval).toBe(5);
    state = gameReducer(state, {
      type: "SET_GAMESHOW_BONUS_INTERVAL",
      bonusInterval: 3,
    });
    expect(state.gameshow.bonusInterval).toBe(3);
  });

  it("CT02: single-use +15s extra time per team adds 15s once and ignores duplicate trigger", () => {
    let state = createInitialMatchState(createMultiQuestionSession(4));
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "gameshow_quiz",
    });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });
    const initialSeconds = state.timeLeftSeconds;

    // 1st trigger for team_1 adds 15s
    state = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_EXTRA_TIME",
      teamId: "team_1",
      seconds: 15,
    });
    expect(state.timeLeftSeconds).toBe(initialSeconds + 15);
    expect(state.gameshow.extraTimeUsedByTeamId["team_1"]).toBe(true);

    // 2nd trigger for team_1 in the same match is ignored
    const afterSecond = gameReducer(state, {
      type: "ACTIVATE_WILDCARD_EXTRA_TIME",
      teamId: "team_1",
      seconds: 15,
    });
    expect(afterSecond.timeLeftSeconds).toBe(initialSeconds + 15);

    // team_2 can still use its own +15s
    const afterTeam2 = gameReducer(afterSecond, {
      type: "ACTIVATE_WILDCARD_EXTRA_TIME",
      teamId: "team_2",
      seconds: 15,
    });
    expect(afterTeam2.timeLeftSeconds).toBe(initialSeconds + 30);
    expect(afterTeam2.gameshow.extraTimeUsedByTeamId["team_2"]).toBe(true);
  });

  it("CT03: triggers bonus round after 3rd question, applies double_next on 4th question, and clears multiplier", () => {
    let state = createInitialMatchState(createMultiQuestionSession(5));
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "gameshow_quiz",
    });
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 2 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Complete Q1 and Q2 without triggering bonus round
    for (let q = 0; q < 2; q += 1) {
      state = gameReducer(state, {
        type: "SELECT_TEAM_OPTION",
        teamId: "team_1",
        optionId: "B",
      });
      state = gameReducer(state, { type: "REVEAL_ANSWER" });
      state = gameReducer(state, { type: "ADVANCE_STEP" });
      expect(state.phase).toBe("SCOREBOARD");
      expect(state.gameshow.pendingBonusRound).toBe(false);
      state = gameReducer(state, { type: "ADVANCE_STEP" });
      expect(state.phase).toBe("QUESTION_ACTIVE");
    }

    // Complete Q3 -> ADVANCE_STEP enters Bonus Round
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });

    expect(state.phase).toBe("SCOREBOARD");
    expect(state.gameshow.pendingBonusRound).toBe(true);
    expect(state.gameshow.bonusCards).toHaveLength(3);
    expect(state.gameshow.bonusCards.every((c) => !c.revealed)).toBe(true);

    // Ensure deterministic double_next card in bonusCards for test
    const injectedDoubleState: MatchState = {
      ...state,
      gameshow: {
        ...state.gameshow,
        bonusTeamId: "team_2",
        bonusCards: [
          {
            id: "bonus_card_1",
            label: "2x na Próxima",
            effect: "double_next",
            revealed: false,
          },
          {
            id: "bonus_card_2",
            label: "+500 Pontos",
            effect: "plus_500",
            revealed: false,
          },
          {
            id: "bonus_card_3",
            label: "Tente de Novo",
            effect: "zero",
            revealed: false,
          },
        ],
      },
    };

    // Cannot skip bonus round via ADVANCE_STEP before picking a card
    expect(
      gameReducer(injectedDoubleState, { type: "ADVANCE_STEP" }),
    ).toBe(injectedDoubleState);
    expect(mapArenaKeyToCommand("ArrowRight", injectedDoubleState)).toBeNull();

    // Pick double_next card for team_2 -> all 3 cards revealed, multiplier 2x stored
    state = gameReducer(injectedDoubleState, {
      type: "GAMESHOW_PICK_BONUS",
      cardId: "bonus_card_1",
      teamId: "team_2",
    });
    expect(state.gameshow.bonusCards.every((c) => c.revealed)).toBe(true);
    expect(state.gameshow.multiplierByTeamId["team_2"]).toBe(2);
    expect(state.gameshow.bonusRoundsCompleted).toBe(1);

    // Advance to Q4
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.currentQuestionIndex).toBe(3);
    expect(state.gameshow.pendingBonusRound).toBe(false);

    // Both teams answer Q4 right; team_2 earns 2x team_1's Q4 points, then multiplier clears
    const team1Before = state.teams.find((t) => t.id === "team_1")!.score;
    const team2Before = state.teams.find((t) => t.id === "team_2")!.score;
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_2",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });

    const team1Earned =
      state.teams.find((t) => t.id === "team_1")!.score - team1Before;
    const team2Earned =
      state.teams.find((t) => t.id === "team_2")!.score - team2Before;
    expect(team1Earned).toBeGreaterThan(0);
    expect(team2Earned).toBe(team1Earned * 2);
    expect(state.gameshow.multiplierByTeamId["team_2"]).toBeUndefined();
  });

  it("CT03b: bonus card +500 awards immediate bonus points and reflects in summary", () => {
    let state = createInitialMatchState(createMultiQuestionSession(4));
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "gameshow_quiz",
    });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    for (let q = 0; q < 3; q += 1) {
      state = gameReducer(state, {
        type: "SELECT_TEAM_OPTION",
        teamId: "team_1",
        optionId: "B",
      });
      state = gameReducer(state, { type: "REVEAL_ANSWER" });
      state = gameReducer(state, { type: "ADVANCE_STEP" });
      if (q < 2) {
        state = gameReducer(state, { type: "ADVANCE_STEP" });
      }
    }

    expect(state.gameshow.pendingBonusRound).toBe(true);
    const withPlus500: MatchState = {
      ...state,
      gameshow: {
        ...state.gameshow,
        bonusTeamId: "team_1",
        bonusCards: [
          {
            id: "bonus_card_1",
            label: "+500 Pontos",
            effect: "plus_500",
            revealed: false,
          },
          {
            id: "bonus_card_2",
            label: "+300 Pontos",
            effect: "plus_300",
            revealed: false,
          },
          {
            id: "bonus_card_3",
            label: "Tente de Novo",
            effect: "zero",
            revealed: false,
          },
        ],
      },
    };
    const scoreBefore = withPlus500.teams[0]!.score;
    state = gameReducer(withPlus500, {
      type: "GAMESHOW_PICK_BONUS",
      cardId: "bonus_card_1",
    });
    expect(state.teams[0]!.score).toBe(scoreBefore + 500);
    expect(state.gameshow.bonusPointsAwarded).toBe(500);

    // Advance & finish Q4
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("FINISHED");

    const summary = buildGameSessionSummary(state, new Date(90_000));
    expect(summary.dynamic).toBe("gameshow_quiz");
    expect(summary.gameshow).toEqual({
      bonusPointsAwarded: 500,
      bonusRoundsCompleted: 1,
    });
  });

  it("CT04 & CT05: short deck (< bonusInterval) finishes cleanly without bonus round and non-gameshow ignores +15s wildcard", () => {
    let state = createInitialMatchState(createMultiQuestionSession(2));
    state = gameReducer(state, {
      type: "SET_DYNAMIC",
      dynamic: "gameshow_quiz",
    });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Q1
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.gameshow.pendingBonusRound).toBe(false);
    state = gameReducer(state, { type: "ADVANCE_STEP" });

    // Q2 -> FINISHED directly
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: "team_1",
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("FINISHED");
    expect(state.gameshow.pendingBonusRound).toBe(false);

    const summary = buildGameSessionSummary(state, new Date(30_000));
    expect(summary.dynamic).toBe("gameshow_quiz");
    expect(summary.gameshow).toEqual({
      bonusPointsAwarded: 0,
      bonusRoundsCompleted: 0,
    });

    // Non-regression: classic / team_battle ignore ACTIVATE_WILDCARD_EXTRA_TIME
    let classicState = createInitialMatchState(createMultiQuestionSession(2));
    classicState = gameReducer(classicState, {
      type: "SET_DYNAMIC",
      dynamic: "classic",
    });
    classicState = gameReducer(classicState, {
      type: "START_GAME",
      nowMs: 1_000,
    });
    const ignored = gameReducer(classicState, {
      type: "ACTIVATE_WILDCARD_EXTRA_TIME",
      teamId: "team_1",
    });
    expect(ignored).toBe(classicState);
  });
});

describe("Abrir a Caixa (open_the_box) FSM Engine", () => {
  it("CT01: gera grade embaralhada com caixas numeradas, equipes 1..6, limite de 20 caixas e bônus balanceado", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "open_the_box" });
    expect(state.dynamic).toBe("open_the_box");
    expect(state.turnMode).toBe("turn_based");
    expect(state.openBoxBonusEnabled).toBe(true);

    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 1 });
    expect(state.teams).toHaveLength(1);
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 6 });
    expect(state.teams).toHaveLength(6);
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 2 });
    expect(state.teams).toHaveLength(2);

    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    expect(state.openBoxBoard).not.toBeNull();
    const board = state.openBoxBoard!;
    expect(board.boxes).toHaveLength(6);
    expect(board.boxes.map((b) => b.boxNumber)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(board.boxes.every((b) => !b.opened)).toBe(true);
    expect(board.activeBoxNumber).toBeNull();
    expect(board.currentTeamIndex).toBe(0);
    expect(new Set(board.boxes.map((b) => b.questionId)).size).toBe(6);
    const bonusCount = board.boxes.filter((b) => b.bonusType !== "none").length;
    expect(bonusCount).toBe(1);
    const bonusType = board.boxes.find((b) => b.bonusType !== "none")!
      .bonusType;
    expect(["plus_200", "double"]).toContain(bonusType);

    let big = createInitialMatchState(createMultiQuestionSession(24));
    big = gameReducer(big, { type: "SET_DYNAMIC", dynamic: "open_the_box" });
    big = gameReducer(big, { type: "START_GAME", nowMs: 1_000 });
    expect(big.openBoxBoard!.boxes).toHaveLength(20);

    let noBonus = createInitialMatchState(createMultiQuestionSession(6));
    noBonus = gameReducer(noBonus, {
      type: "SET_DYNAMIC",
      dynamic: "open_the_box",
    });
    noBonus = gameReducer(noBonus, {
      type: "SET_OPEN_BOX_BONUS",
      enabled: false,
    });
    expect(noBonus.openBoxBonusEnabled).toBe(false);
    noBonus = gameReducer(noBonus, { type: "START_GAME", nowMs: 1_000 });
    expect(
      noBonus.openBoxBoard!.boxes.every((b) => b.bonusType === "none"),
    ).toBe(true);
  });

  it("CT02: seleciona caixa, exibe a pergunta vinculada, bloqueia reabertura e passa a vez", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "open_the_box" });
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 2 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    const board = state.openBoxBoard!;
    const plainBox = board.boxes.find((b) => b.bonusType === "none")!;
    const bonusBox = board.boxes.find((b) => b.bonusType !== "none")!;
    const select = (
      st: typeof state,
      boxNumber: number,
    ): typeof state =>
      gameReducer(st, { type: "OPEN_BOX_SELECT", boxNumber });

    state = select(state, plainBox.boxNumber);
    expect(state.openBoxBoard!.activeBoxNumber).toBe(plainBox.boxNumber);
    const active = getActiveQuestions(state.questions);
    expect(active[state.currentQuestionIndex]!.id).toBe(plainBox.questionId);
    expect(state.activeTeamId).toBe(state.teams[0]!.id);
    expect(state.timeLeftSeconds).toBe(
      active[state.currentQuestionIndex]!.timeLimitSeconds,
    );

    const duringOpen = select(state, bonusBox.boxNumber);
    expect(duringOpen).toBe(state);

    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: state.activeTeamId,
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.teams[0]!.score).toBe(1000);
    expect(state.teams[0]!.correctCount).toBe(1);

    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    const updated = state.openBoxBoard!;
    expect(updated.activeBoxNumber).toBeNull();
    const openedPlain = updated.boxes.find(
      (b) => b.boxNumber === plainBox.boxNumber,
    )!;
    expect(openedPlain.opened).toBe(true);
    expect(openedPlain.answeredCorrectly).toBe(true);
    expect(updated.currentTeamIndex).toBe(1);
    expect(state.activeTeamId).toBe(state.teams[1]!.id);

    const reopened = select(state, plainBox.boxNumber);
    expect(reopened).toBe(state);

    state = select(state, bonusBox.boxNumber);
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: state.activeTeamId,
      optionId: "B",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    const expectedBonusScore =
      bonusBox.bonusType === "plus_200" ? 1200 : 2000;
    expect(state.teams[1]!.score).toBe(expectedBonusScore);
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.openBoxBoard!.currentTeamIndex).toBe(0);
  });

  it("CT03: timeout em caixa aberta revela gabarito sem pontuar e marca a caixa como aberta", () => {
    let state = createInitialMatchState(createMultiQuestionSession(4));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "open_the_box" });
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 1 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    // Timer não corre na fase de escolha da caixa
    const idleTick = gameReducer(state, { type: "TICK_TIMER" });
    expect(idleTick).toBe(state);

    const closedBox = state.openBoxBoard!.boxes.find((b) => !b.opened)!;
    state = gameReducer(state, {
      type: "OPEN_BOX_SELECT",
      boxNumber: closedBox.boxNumber,
    });
    const limit = state.timeLeftSeconds;
    for (let tick = 0; tick < limit; tick += 1) {
      state = gameReducer(state, { type: "TICK_TIMER" });
    }
    expect(state.phase).toBe("REVEAL_ANSWER");
    expect(state.teams[0]!.score).toBe(0);
    expect(state.teams[0]!.correctCount).toBe(0);

    state = gameReducer(state, { type: "ADVANCE_STEP" });
    expect(state.phase).toBe("QUESTION_ACTIVE");
    const timeoutBox = state.openBoxBoard!.boxes.find(
      (b) => b.boxNumber === closedBox.boxNumber,
    )!;
    expect(timeoutBox.opened).toBe(true);
    expect(timeoutBox.answeredCorrectly).toBe(false);
  });

  it("CT04: conclui ao abrir todas as caixas, valida resumo e atalhos de teclado", () => {
    let state = createInitialMatchState(createMultiQuestionSession(6));
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "open_the_box" });
    state = gameReducer(state, { type: "SET_TEAM_COUNT", count: 2 });
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });

    expect(mapArenaKeyToCommand("1", state)).toEqual({
      kind: "OPEN_BOX",
      boxNumber: 1,
    });
    expect(mapArenaKeyToCommand(" ", state)).toBeNull();

    const boxes = [...state.openBoxBoard!.boxes];
    for (const box of boxes) {
      state = gameReducer(state, {
        type: "OPEN_BOX_SELECT",
        boxNumber: box.boxNumber,
      });
      state = gameReducer(state, {
        type: "SELECT_TEAM_OPTION",
        teamId: state.activeTeamId,
        optionId: "A",
      });
      state = gameReducer(state, { type: "REVEAL_ANSWER" });
      state = gameReducer(state, { type: "ADVANCE_STEP" });
    }

    expect(state.phase).toBe("FINISHED");
    expect(state.openBoxBoard!.boxes.every((b) => b.opened)).toBe(true);

    const summary = buildGameSessionSummary(state, new Date(46_000));
    expect(summary.dynamic).toBe("open_the_box");
    expect(summary.questionStats).toHaveLength(6);
    expect(summary.overallAccuracy).toBe(0);
    expect(summary.teamRankings?.every((r) => r.score === 0)).toBe(true);

    const backToLobby = resetMatchStateToLobby(state);
    expect(backToLobby.phase).toBe("LOBBY");
    expect(backToLobby.dynamic).toBe("open_the_box");
    expect(backToLobby.openBoxBoard).toBeNull();
  });
});

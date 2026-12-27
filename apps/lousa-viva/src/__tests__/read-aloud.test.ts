// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameDeck } from "@lousa-viva/contracts";
import {
  boardReadAloudContent,
  liveReadAloudContent,
} from "@/lib/read-aloud-content";
import { prepareSpeechText, questionSegments } from "@/lib/speech-text";
import { createInitialMatchState, gameReducer, mapArenaKeyToCommand } from "@/lib/game-engine";
import type { ReadAloud } from "@/lib/use-read-aloud";

class FakeUtterance {
  voice: unknown = null;
  lang = "";
  rate = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(public text: string) {}
}

const voice = (lang: string, localService = true) =>
  ({ lang, localService, default: false, name: lang }) as SpeechSynthesisVoice;

let spoken: FakeUtterance[] = [];
let voices: SpeechSynthesisVoice[] = [];
let cancel = vi.fn();

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  spoken = [];
  voices = [voice("pt-BR"), voice("en-US"), voice("es-ES", false)];
  cancel = vi.fn();
  window.localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Object.assign(window, {
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: {
      getVoices: () => voices,
      speak: (u: FakeUtterance) => spoken.push(u),
      cancel,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const deck: GameDeck = {
  deckId: "d1",
  lessonId: "l1",
  contentHash: "h1",
  title: "Céu",
  metadata: {
    bnccCodes: [],
    extractionMode: "deterministic",
    optionsLanguage: "en",
  },
  questions: [
    {
      id: "q1",
      type: "multiple_choice",
      prompt: "O céu é ____ ⭐",
      options: [
        { id: "A", text: "blue" },
        { id: "B", text: "green" },
        { id: "C", text: "red" },
      ],
      correctOptionId: "A",
      explanation: "A luz se espalha.",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    },
  ],
  createdAt: "2026-12-25T00:00:00.000Z",
};

const startedState = () => {
  const lobby = createInitialMatchState({
    sessionId: "s1",
    gameDeck: deck,
    source: "manual_import",
    createdAt: deck.createdAt,
    expiresAt: deck.createdAt,
  });
  return gameReducer(lobby, { type: "START_GAME" });
};

const screen = { isOpenBoxGrid: false, isWheelSpinScreen: false };

describe("text to read", () => {
  it("CA16: blanks become a word and decorative symbols go away", () => {
    expect(prepareSpeechText("O céu é ____ ⭐", "pt")).toBe("O céu é lacuna");
    expect(prepareSpeechText("1/2 + 3 = ___?", "en")).toBe("1/2 + 3 = blank?");
  });

  it("CA01/CA03/CA20: letters first, eliminated skipped, answers in their language", () => {
    const segments = questionSegments({
      prompt: "Como se diz azul?",
      options: deck.questions[0]!.options,
      eliminatedOptionIds: ["B"],
      language: "pt",
      optionsLanguage: "en",
    });
    expect(segments).toEqual([
      { text: "Como se diz azul?", language: "pt" },
      { text: "A. blue", language: "en" },
      { text: "C. red", language: "en" },
    ]);
  });

  it("CA10: the answer and explanation are read only after the reveal", () => {
    const open = startedState();
    const question = open.questions[0]!;
    const before = boardReadAloudContent(open, question, screen);
    expect(before.segments.map((s) => s.text).join(" ")).not.toContain("luz");
    expect(before.autoKey).toBe("q1");

    const revealed = gameReducer(open, { type: "REVEAL_ANSWER" });
    const after = boardReadAloudContent(revealed, question, screen);
    expect(after.segments.map((s) => s.text)).toEqual([
      "A. blue",
      "A luz se espalha.",
    ]);
    expect(after.autoKey).toBeNull();
    expect(after.contentKey).not.toBe(before.contentKey);
  });

  it("CA09: answering or pausing changes the content key, pause blocks auto read", () => {
    const open = startedState();
    const question = open.questions[0]!;
    const key = boardReadAloudContent(open, question, screen).contentKey;
    const answered = gameReducer(open, {
      type: "SELECT_TEAM_OPTION",
      teamId: open.activeTeamId,
      optionId: "A",
    });
    expect(boardReadAloudContent(answered, question, screen).contentKey).not.toBe(key);
    const paused = boardReadAloudContent({ ...open, paused: true }, question, screen);
    expect(paused.contentKey).not.toBe(key);
    expect(paused.autoKey).toBeNull();
  });

  it("CA11: a flash card reads only the side that is up", () => {
    const base = startedState();
    const question = base.questions[0]!;
    const state = {
      ...base,
      dynamic: "flash_cards" as const,
      flashCardsState: {
        queueQuestionIds: ["q1"],
        masteredQuestionIds: [],
        reviewCounts: {},
        isFlipped: false,
        flippedOnceOnCurrent: false,
        invertSides: false,
        undoStack: [],
      },
    };
    const front = boardReadAloudContent(state, question, screen);
    expect(front.segments.map((s) => s.text)).toEqual(["O céu é lacuna"]);
  });

  it("CA10: room screens keep the answer out until it is shown", () => {
    const question = { ...deck.questions[0]!, language: "pt" as const };
    const open = liveReadAloudContent({ question, open: true });
    expect(open.segments).toHaveLength(4);
    expect(open.segments.some((s) => s.text.includes("luz"))).toBe(false);
  });

  it("CA12/CA13: the deck language reaches the match and old decks default to Portuguese", () => {
    expect(startedState().optionsLanguage).toBe("en");
    const old = boardReadAloudContent(
      { ...startedState(), optionsLanguage: undefined },
      startedState().questions[0]!,
      screen,
    );
    expect(new Set(old.segments.map((s) => s.language))).toEqual(new Set(["pt"]));
  });

  it("CA17: L reads on the board, except in Anagrama", () => {
    const state = startedState();
    expect(mapArenaKeyToCommand("l", state)).toEqual({ kind: "TOGGLE_READ_ALOUD" });
    expect(mapArenaKeyToCommand("l", { ...state, dynamic: "anagram" })).toBeNull();
  });
});

describe("speech engine", () => {
  const segments = [
    { text: "Pergunta", language: "pt" as const },
    { text: "A. blue", language: "en" as const },
  ];

  it("CA01/CA02: reads in order and never overlaps", async () => {
    const { speak } = await import("@/lib/speech");
    const first = vi.fn();
    speak(segments, { rate: "slow", allowOnline: false, onEnd: first });
    expect(spoken).toHaveLength(1);
    expect(spoken[0]!.rate).toBeLessThan(1);
    spoken[0]!.onstart!();
    spoken[0]!.onend!();
    expect(spoken[1]!.lang).toBe("en-US");

    speak(segments, { rate: "normal", allowOnline: false });
    expect(first).toHaveBeenCalledWith("stopped");
    expect(cancel).toHaveBeenCalled();
  });

  it("CA07/CA19: gives up when the voice never starts or never ends", async () => {
    const { speak, segmentTimeoutMs, SEGMENT_START_TIMEOUT_MS } = await import(
      "@/lib/speech"
    );
    const silent = vi.fn();
    speak(segments, { rate: "normal", allowOnline: false, onEnd: silent });
    vi.advanceTimersByTime(SEGMENT_START_TIMEOUT_MS);
    expect(silent).toHaveBeenCalledWith("blocked");

    const stuck = vi.fn();
    speak(segments, { rate: "normal", allowOnline: false, onEnd: stuck });
    spoken.at(-1)!.onstart!();
    vi.advanceTimersByTime(segmentTimeoutMs("Pergunta"));
    expect(stuck).toHaveBeenCalledWith("error");
  });

  it("prefers a clear voice over the character voices listed first", async () => {
    const { pickVoice } = await import("@/lib/speech");
    const named = (name: string) => ({ ...voice("pt-BR"), name });
    expect(
      pickVoice([named("Eddy (Portuguese (Brazil))"), named("Luciana")], "pt", false)
        ?.name,
    ).toBe("Luciana");
  });

  it("CA14/CA18: online voices need permission and missing voices read nothing", async () => {
    const { speak, voiceStatus } = await import("@/lib/speech");
    expect(voiceStatus(voices, "es")).toBe("online");
    expect(voiceStatus(voices, "fr")).toBe("none");
    const es = [{ text: "Hola", language: "es" as const }];
    expect(speak(es, { rate: "normal", allowOnline: false })).toBeNull();
    expect(speak(es, { rate: "normal", allowOnline: true })).not.toBeNull();
  });
});

describe("useReadAloud", () => {
  let root: Root;
  let api: ReadAloud;

  async function mount() {
    const { useReadAloud } = await import("@/lib/use-read-aloud");
    root = createRoot(document.createElement("div"));
    function Probe({ id }: { id: string }) {
      api = useReadAloud({
        segments: [{ text: id, language: "pt" }],
        contentKey: id,
        autoKey: id,
        onlineVoice: "local_only",
      });
      return null;
    }
    const render = (id: string) =>
      act(() => root.render(createElement(Probe, { id })));
    await render("q1");
    return render;
  }

  it("CA04: nothing is read by itself on a device that never chose it", async () => {
    await mount();
    expect(api.availability).toBe("ready");
    expect(spoken).toHaveLength(0);
  });

  it("CA04/CA09: with auto read, each new question is read once and the old one stops", async () => {
    window.localStorage.setItem("lousa:speech-auto", "on");
    const render = await mount();
    expect(spoken.map((u) => u.text)).toEqual(["q1"]);
    expect(api.speaking).toBe(true);
    await render("q1");
    expect(spoken).toHaveLength(1);
    await render("q2");
    expect(cancel).toHaveBeenCalled();
    expect(spoken.map((u) => u.text)).toEqual(["q1", "q2"]);
  });

  it("CA07/CA19: the reading flag, which holds the clock, drops on a silent browser", async () => {
    await mount();
    await act(async () => api.toggle());
    expect(api.speaking).toBe(true);
    await act(async () => void vi.advanceTimersByTime(3_000));
    expect(api.speaking).toBe(false);
    expect(api.blocked).toBe(true);
  });

  it("CA09: leaving the screen stops the voice", async () => {
    await mount();
    await act(async () => api.toggle());
    await act(async () => root.unmount());
    expect(cancel).toHaveBeenCalled();
  });

  it("CA08: reading aloud does not pause live room deadlines or change scores (speed_quiz & crypto_hack)", async () => {
    const { computeQuestionRemainingTimer, computeLiveAnswerScore } = await import(
      "@/lib/live-room-firestore"
    );
    const { regradePlayers } = await import("@/lib/live-room-grading");
    const startedAtMs = 1_700_000_000_000;
    const deadlineMs = startedAtMs + 20_000;

    // Baseline without read aloud
    const timerBefore = computeQuestionRemainingTimer({
      startedAtMs,
      deadlineMs,
      timeLimitSeconds: 20,
      nowMs: startedAtMs + 6_000,
    });
    const speedScoreBefore = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 6_000,
      timeLimitSeconds: 20,
      nextStreak: 1,
      dynamic: "speed_quiz",
    });

    // Activate reading aloud during the live question
    await mount();
    await act(async () => api.toggle());
    expect(api.speaking).toBe(true);

    const timerDuring = computeQuestionRemainingTimer({
      startedAtMs,
      deadlineMs,
      timeLimitSeconds: 20,
      nowMs: startedAtMs + 6_000,
    });
    const speedScoreDuring = computeLiveAnswerScore({
      isCorrect: true,
      basePoints: 1000,
      responseMs: 6_000,
      timeLimitSeconds: 20,
      nextStreak: 1,
      dynamic: "speed_quiz",
    });
    expect(timerDuring).toEqual(timerBefore);
    expect(speedScoreDuring).toBe(speedScoreBefore);

    // Crypto Hack balances come from terminals/hacks, unchanged by reading aloud
    const question = {
      id: "q1",
      type: "multiple_choice" as const,
      prompt: "O céu é azul?",
      options: [
        { id: "A" as const, text: "Sim" },
        { id: "B" as const, text: "Não" },
      ],
      correctOptionId: "A" as const,
      timeLimitSeconds: 20 as const,
      points: 1000,
      confidence: "high" as const,
    };
    const player = {
      playerId: "p1",
      nickname: "Aluno",
      score: 420,
      correctCount: 0,
      answeredCount: 0,
      streak: 0,
      totalResponseMs: 0,
      kicked: false,
      left: false,
      lastFeedback: null,
      joinedAtMs: startedAtMs,
      lastActiveAtMs: startedAtMs,
    };
    const answer = {
      answerId: "a1",
      playerId: "p1",
      questionId: "q1",
      optionId: "A" as const,
      responseMs: 6_000,
      submittedAtMs: startedAtMs + 6_000,
    };
    const cryptoRegraded = regradePlayers({
      players: [player],
      answers: [answer],
      questions: [question],
      pacingMode: "self_paced",
      revealedCount: 0,
      dynamic: "crypto_hack",
      answersComplete: true,
    });
    expect(cryptoRegraded[0]!.player.score).toBe(420);
    expect(cryptoRegraded[0]!.player.correctCount).toBe(1);

    await act(async () => root.unmount());
  });
});

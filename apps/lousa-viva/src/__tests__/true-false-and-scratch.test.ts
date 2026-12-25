import type { GameDeck, GameQuestion } from "@lousa-viva/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBlankMatch } from "@/lib/blank-match";
import {
  ingestPlainTextClient,
  regenerateSingleQuestionWithKeyClient,
  translateDeckClient,
} from "@/lib/client-ingest";
import {
  buildGameDeckFromMatchState,
  exportGameDeckToJson,
  parseImportedGameDeckJson,
} from "@/lib/deck-portability";
import {
  createInitialMatchState,
  gameReducer,
  getIncompleteQuestions,
  getPlayableQuestions,
  type GameAction,
  type MatchState,
} from "@/lib/game-engine";
import { buildGradeInstructions, parseGradeLevel } from "@/lib/grade-levels";
import {
  discardMatch,
  listDraftMatches,
  loadMatchState,
  saveMatchState,
  saveMatchSummary,
} from "@/lib/match-storage";
import { getQuestionIssues } from "@/lib/question-rules";

function question(id: string, patch: Partial<GameQuestion> = {}): GameQuestion {
  return {
    id,
    type: "multiple_choice",
    prompt: `Pergunta ${id}?`,
    options: (["A", "B", "C", "D"] as const).map((o) => ({ id: o, text: `${id}-${o}` })),
    correctOptionId: "C",
    timeLimitSeconds: 30,
    points: 1000,
    confidence: "high",
    ...patch,
  };
}

const trueFalse = (id: string) =>
  question(id, {
    type: "true_false",
    options: [
      { id: "A", text: "Verdadeiro" },
      { id: "B", text: "Falso" },
    ],
    correctOptionId: "B",
  });

function deck(questions: GameQuestion[]): GameDeck {
  return {
    deckId: "deck_1",
    lessonId: "lsn_1",
    contentHash: "hash_1",
    title: "Aula",
    metadata: { bnccCodes: [], extractionMode: "deterministic" },
    questions,
    createdAt: "2026-12-25T12:00:00.000Z",
  };
}

function match(questions: GameQuestion[]): MatchState {
  return createInitialMatchState({
    sessionId: "sess_1",
    gameDeck: deck(questions),
    source: "manual_import",
    createdAt: "2026-12-25T12:00:00.000Z",
    expiresAt: "2026-12-26T12:00:00.000Z",
  });
}

const run = (state: MatchState, ...actions: GameAction[]) =>
  actions.reduce(gameReducer, state);

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

function stubAi(...replies: unknown[]) {
  const prompts: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      prompts.push(String(init.body));
      const reply = replies[Math.min(prompts.length, replies.length) - 1];
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }],
        }),
        { status: 200 },
      );
    }),
  );
  return prompts;
}

afterEach(() => vi.unstubAllGlobals());

const aiKey = { apiKey: "test-key", model: "gemini-3.5-flash-lite", provider: "gemini" as const };
const lesson =
  "O ciclo da água\n\nA água dos rios evapora com o calor do Sol, forma nuvens e volta como chuva.";

describe("creating from scratch", () => {
  const blank = () =>
    createBlankMatch({ sessionId: "sess_new", title: " Meu jogo ", ownerUid: null });

  it("starts with one empty question that cannot be played", () => {
    const state = blank();
    expect(state.lessonTitle).toBe("Meu jogo");
    expect(state.questions).toHaveLength(1);
    expect(state.questions[0]!.prompt).toBe("");
    expect(state.questions[0]!.options.map((o) => o.text)).toEqual(["", "", "", ""]);
    expect(getQuestionIssues(state.questions[0]!).map((i) => i.kind)).toEqual([
      "prompt", "option", "option", "option", "option", "correct",
    ]);
    expect(run(state, { type: "START_GAME", nowMs: 1 }).phase).toBe("LOBBY");
  });

  it("adds a True/False in the current language and completes it", () => {
    let state = run(blank(), { type: "ADD_QUESTION", question: { type: "true_false" }, locale: "en-US" });
    const id = state.questions[1]!.id;
    expect(state.questions[1]!.options.map((o) => o.text)).toEqual(["True", "False"]);
    state = run(state, {
      type: "UPDATE_QUESTION",
      questionId: id,
      patch: { prompt: "Water boils.", correctOptionId: "B" },
    });
    expect(getQuestionIssues(state.questions[1]!)).toEqual([]);
    expect(getIncompleteQuestions(state.questions)).toHaveLength(1);
    state = run(state, { type: "TOGGLE_QUESTION_ENABLED", questionId: state.questions[0]!.id });
    expect(run(state, { type: "START_GAME", nowMs: 1 }).phase).toBe("QUESTION_ACTIVE");
  });

  it("stops at 50 questions", () => {
    let state = blank();
    for (let i = 0; i < 60; i += 1) state = run(state, { type: "ADD_QUESTION" });
    expect(state.questions).toHaveLength(50);
    expect(
      run(state, { type: "DUPLICATE_QUESTION", questionId: state.questions[0]!.id }).questions,
    ).toHaveLength(50);
  });
});

describe("editing types and options", () => {
  it("converts both ways, keeping the rest and asking for the answer", () => {
    const start = match([question("q", { explanation: "porque sim", bnccCode: "EF05CI02" })]);
    const asTf = run(start, { type: "CONVERT_QUESTION_TYPE", questionId: "q", to: "true_false" });
    const q = asTf.questions[0]!;
    expect(q).toMatchObject({
      type: "true_false",
      prompt: "Pergunta q?",
      explanation: "porque sim",
      bnccCode: "EF05CI02",
      missingAnswer: true,
    });
    const back = run(asTf, { type: "CONVERT_QUESTION_TYPE", questionId: "q", to: "multiple_choice" });
    expect(back.questions[0]!.options.map((o) => o.text)).toEqual(["", "", "", ""]);
  });

  it("removes options, keeps the right text and respects 2 to 4", () => {
    let state = match([question("q")]);
    state = run(state, { type: "REMOVE_OPTION", questionId: "q", optionId: "B" });
    let q = state.questions[0]!;
    expect(q.options.map((o) => o.id)).toEqual(["A", "B", "C"]);
    expect(q.options.find((o) => o.id === q.correctOptionId)!.text).toBe("q-C");
    state = run(state, { type: "REMOVE_OPTION", questionId: "q", optionId: q.correctOptionId });
    q = state.questions[0]!;
    expect(q.missingAnswer).toBe(true);
    state = run(state, { type: "REMOVE_OPTION", questionId: "q", optionId: "A" });
    expect(state.questions[0]!.options).toHaveLength(2);
    for (let i = 0; i < 4; i += 1) state = run(state, { type: "ADD_OPTION", questionId: "q" });
    expect(state.questions[0]!.options).toHaveLength(4);
  });
});

describe("saving, exporting and reopening", () => {
  it("keeps a 2-option Sim/Não as multiple choice", () => {
    const yesNo = question("s", {
      options: [{ id: "A", text: "Sim" }, { id: "B", text: "Não" }],
      correctOptionId: "B",
    });
    const json = exportGameDeckToJson(deck([yesNo]));
    const parsed = parseImportedGameDeckJson(JSON.parse(json));
    expect(parsed.ok && parsed.gameDeck.questions[0]).toMatchObject({
      type: "multiple_choice",
      options: yesNo.options,
      correctOptionId: "B",
    });
  });

  it("reads an old Sim/Não saved as True/False as multiple choice, texts intact", () => {
    const old = question("s", {
      type: "true_false",
      options: [{ id: "A", text: "Sim" }, { id: "B", text: "Não" }],
      correctOptionId: "A",
    });
    expect(match([old]).questions[0]).toMatchObject({ type: "multiple_choice", options: old.options });
    expect(match([trueFalse("v")]).questions[0]!.type).toBe("true_false");
  });

  it("never saves a question whose answer was not marked", () => {
    const state = run(match([question("q")]), {
      type: "CONVERT_QUESTION_TYPE", questionId: "q", to: "true_false",
    });
    expect(() => buildGameDeckFromMatchState(state)).toThrow();
  });
});

describe("games that skip True/False", () => {
  const mixed = () =>
    match([question("m1"), trueFalse("v1"), question("m2"), trueFalse("v2")]);

  it.each(["memory_game", "anagram", "unjumble"] as const)("%s uses only the others", (dynamic) => {
    const state = run(mixed(), { type: "SET_DYNAMIC", dynamic });
    expect(getPlayableQuestions(state).map((q) => q.id)).toEqual(["m1", "m2"]);
    const started = run(state, { type: "START_GAME", nowMs: 1 });
    expect(started.phase).toBe("QUESTION_ACTIVE");
    const used = started.memoryBoard?.cards.map((c) => c.pairId) ?? [];
    expect(used.every((id) => id.startsWith("m"))).toBe(true);
  });

  it("does not start with only True/False", () => {
    const state = run(match([trueFalse("v1")]), { type: "SET_DYNAMIC", dynamic: "memory_game" });
    expect(run(state, { type: "START_GAME", nowMs: 1 }).phase).toBe("LOBBY");
  });
});

describe("drafts on this device", () => {
  const stores = () => ({ session: memoryStorage(), local: memoryStorage() });
  const draft = (id: string, ownerUid: string | null, edited = true): MatchState => ({
    ...match([question("q")]),
    sessionId: id,
    ownerUid,
    edited,
  });

  it("lists only edited games of the same account", () => {
    const s = stores();
    saveMatchState(draft("a", "uid_a"), s, 1000);
    saveMatchState(draft("anon", null), s, 1000);
    saveMatchState(draft("untouched", null, false), s, 1000);
    saveMatchState(match([question("q")]), s, 1000);
    expect(listDraftMatches("uid_a", s, 2000).map((d) => d.sessionId)).toEqual(["a"]);
    expect(listDraftMatches("uid_b", s, 2000)).toEqual([]);
    expect(listDraftMatches(null, s, 2000).map((d) => d.sessionId)).toEqual(["anon"]);
    discardMatch("anon", s);
    expect(listDraftMatches(null, s, 2000)).toEqual([]);
    expect(loadMatchState("anon", s)).toBeNull();
  });

  it("is not pushed out by played sessions, and expires after 7 days", () => {
    const s = stores();
    saveMatchState(draft("keep", null), s, 1000);
    for (let i = 0; i < 20; i += 1) {
      const sessionId = `played_${i}`;
      saveMatchState(draft(sessionId, null, false), s, 2000 + i);
      saveMatchSummary({ sessionId } as never, s, 2000 + i);
    }
    expect(listDraftMatches(null, s, 3000).map((d) => d.sessionId)).toEqual(["keep"]);
    expect(listDraftMatches(null, s, 1000 + 8 * 86_400_000)).toEqual([]);
  });
});

describe("AI by question type (client)", () => {
  const tf = (n: number, answer: boolean) => ({
    type: "true_false", prompt: `Afirmação ${n}.`, answer,
  });
  const mc = (n: number) => ({
    prompt: `Escolha ${n}?`, options: ["a", "b", "c", "d"], correctIndex: 1,
  });

  it("asks for and keeps only True/False", async () => {
    const prompts = stubAi({ questions: [tf(1, true), mc(1), tf(2, false), tf(3, true), tf(4, false), tf(5, true)] });
    const { gameDeck } = await ingestPlainTextClient(lesson, { aiKey, targetCount: 4, questionStyle: "true_false" });
    expect(gameDeck.questions).toHaveLength(4);
    expect(gameDeck.questions.every((q) => q.type === "true_false")).toBe(true);
    expect(gameDeck.questions[1]!.options.map((o) => o.text)).toEqual(["Verdadeiro", "Falso"]);
    expect(gameDeck.questions[1]!.correctOptionId).toBe("B");
    expect(prompts[0]).toContain("Verdadeiro ou Falso");
  });

  it("mixes half and half", async () => {
    stubAi({ questions: [mc(1), mc(2), mc(3), mc(4), tf(1, true), tf(2, false), tf(3, true)] });
    const { gameDeck } = await ingestPlainTextClient(lesson, { aiKey, targetCount: 6, questionStyle: "mixed" });
    expect(gameDeck.questions.filter((q) => q.type === "true_false")).toHaveLength(3);
    expect(gameDeck.questions).toHaveLength(6);
  });

  it("stays multiple choice when untouched", async () => {
    const prompts = stubAi({ questions: [mc(1), tf(1, true), mc(2), mc(3), mc(4)] });
    const { gameDeck, aiWarning } = await ingestPlainTextClient(lesson, { aiKey, targetCount: 4 });
    expect(gameDeck.questions.every((q) => q.type === "multiple_choice")).toBe(true);
    expect(prompts[0]).not.toContain("Verdadeiro ou Falso");
    expect(aiWarning).toBeUndefined();
  });

  it("says so when the type could not be applied", async () => {
    const result = await ingestPlainTextClient(lesson, { targetCount: 4, questionStyle: "true_false" });
    expect(result.aiWarning).toContain("não foi aplicado");
  });

  it("regenerates a True/False as True/False and rejects another kind", async () => {
    const original = trueFalse("v");
    stubAi({ questions: [tf(9, true)] });
    const fresh = await regenerateSingleQuestionWithKeyClient(original, "Aula", aiKey);
    expect(fresh).toMatchObject({ type: "true_false", correctOptionId: "A" });
    stubAi({ questions: [mc(1)] });
    await expect(regenerateSingleQuestionWithKeyClient(original, "Aula", aiKey)).rejects.toThrow();
  });

  it("drops the option count rule for True/False with a school year", () => {
    const grade = parseGradeLevel("1º Ano EF");
    expect(buildGradeInstructions(grade)).toContain("Exatamente 3 alternativas");
    expect(buildGradeInstructions(grade, "true_false")).not.toContain("alternativas em");
    expect(buildGradeInstructions(grade, "true_false")).toContain("no máximo 10 palavras");
  });

  it.each([
    ["es", ["Verdadero", "Falso"]],
    ["fr", ["Vrai", "Faux"]],
    ["en", ["True", "False"]],
  ])("translates True/False to the fixed pair of %s", async (lang, texts) => {
    const prompts = stubAi({ title: "T", questions: [{ id: "v", prompt: "X" }] });
    const translated = await translateDeckClient(deck([trueFalse("v")]), lang, aiKey);
    expect(translated.questions[0]).toMatchObject({ type: "true_false", correctOptionId: "B" });
    expect(translated.questions[0]!.options.map((o) => o.text)).toEqual(texts);
    expect(prompts[0]).not.toContain("Verdadeiro");
    expect(match(translated.questions).questions[0]!.type).toBe("true_false");
  });
});

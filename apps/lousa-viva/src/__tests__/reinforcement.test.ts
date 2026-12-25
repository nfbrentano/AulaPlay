import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  GameDeck,
  GameQuestion,
  GameSessionQuestionStat,
  GameSessionSummary,
} from "@lousa-viva/contracts/schemas";
import { generateReinforcementQuestionsWithKeyClient } from "@/lib/client-ingest";
import type { MatchState } from "@/lib/game-engine";
import {
  buildReinforcementDeckFromSummary,
  deckFromMatchState,
  OriginalQuestionUnavailableError,
} from "@/lib/deck-portability";
import {
  createSingleFlight,
  ReinforcementTimeoutError,
  withTimeout,
} from "@/lib/reinforcement";

const aiKey = { apiKey: "test-key", model: "gemini-test" };

function stat(id: string, prompt: string): GameSessionQuestionStat {
  return {
    questionId: id,
    prompt,
    correctOptionId: "A",
    explanation: "A planta usa a luz para produzir alimento.",
    bnccCode: "EF06CI05",
    totalAnswers: 10,
    correctAnswers: 2,
    accuracyPercent: 20,
  };
}

const missed = stat("q1", "O que as plantas fazem na fotossíntese?");

function original(source: GameSessionQuestionStat): GameQuestion {
  return {
    id: source.questionId,
    type: "multiple_choice",
    prompt: source.prompt,
    options: (["A", "B", "C", "D"] as const).map((id) => ({
      id,
      text: `Opção ${id}`,
    })),
    correctOptionId: "A",
    timeLimitSeconds: 30,
    points: 1000,
    confidence: "high",
  };
}

function deckWith(...stats: GameSessionQuestionStat[]): GameDeck {
  return {
    deckId: "deck_1",
    lessonId: "lsn_1",
    contentHash: "hash_1",
    title: "Plantas",
    metadata: { bnccCodes: [], extractionMode: "deterministic" },
    createdAt: "2026-12-24T10:00:00.000Z",
    questions: stats.map(original),
  };
}

const summary: GameSessionSummary = {
  sessionId: "sess_1",
  deckId: "deck_1",
  lessonId: "lsn_1",
  lessonTitle: "Plantas",
  subject: "Ciências",
  grade: "6º Ano EF",
  bnccCodes: ["EF06CI05"],
  mode: "teams_board",
  dynamic: "team_battle",
  totalParticipants: 2,
  overallAccuracy: 20,
  questionStats: [missed],
  teamRankings: [
    { rank: 1, teamName: "Apelido Secreto", score: 100, correctCount: 1 },
  ],
  completedAt: "2026-12-24T10:00:00.000Z",
  durationSeconds: 60,
};

const good = (prompt: string) => ({
  prompt,
  options: ["Alimento", "Pedra", "Vidro", "Metal"],
  correctIndex: 0,
  explanation: "Porque sim.",
  bnccCode: "EF09CI99",
});

function stubAi(questions: unknown[]) {
  const prompts: string[] = [];
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    prompts.push(String(init?.body ?? ""));
    const text = JSON.stringify({ questions });
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return { prompts, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Reforço de uma pergunta só", () => {
  it("CA01/CA02/CA03: pede 4 novas e abre com a original primeiro", async () => {
    const { prompts, fetchMock } = stubAi(
      [1, 2, 3, 4].map((i) => good(`Nova pergunta ${i}?`)),
    );
    const aiQuestions = await generateReinforcementQuestionsWithKeyClient(
      [missed],
      "Plantas",
      aiKey,
      { grade: "6º Ano EF", subject: "Ciências" },
    );
    const deck = buildReinforcementDeckFromSummary({
      summary,
      attentionStats: [missed],
      originalDeck: deckWith(missed),
      aiQuestions,
    });

    expect(deck.questions.map((q) => q.prompt)).toEqual([
      missed.prompt,
      "Nova pergunta 1?",
      "Nova pergunta 2?",
      "Nova pergunta 3?",
      "Nova pergunta 4?",
    ]);
    expect(aiQuestions.every((q) => q.bnccCode === "EF06CI05")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const sent = prompts.join("");
    expect(sent).toContain("exatamente 4 questões");
    expect(sent).toContain(missed.prompt);
    expect(sent).toContain("Ciências");
    expect(sent).toContain("EF06CI05");
    expect(sent).toContain("6º ano do Ensino Fundamental");
    expect(sent).toContain("mesmo idioma da questão original");
    // CA09: nothing about who played goes to the AI.
    expect(sent).not.toContain("Apelido Secreto");
  });

  it("CA04: descarta a repetida, a incompleta e a de alternativas iguais", async () => {
    stubAi([
      good("o que as plantas fazem na FOTOSSÍNTESE"),
      { ...good("Só duas alternativas?"), options: ["Sim", "Não"] },
      { ...good("Alternativas iguais?"), options: ["Sim", "Sim", "Não", "Talvez"] },
      good("Onde acontece a fotossíntese?"),
      good("Onde acontece a fotossíntese?"),
    ]);
    const questions = await generateReinforcementQuestionsWithKeyClient(
      [missed],
      "Plantas",
      aiKey,
    );
    expect(questions.map((q) => q.prompt)).toEqual([
      "Onde acontece a fotossíntese?",
    ]);
  });

  it("CA06: sem nada válido, falha com mensagem em vez de criar o jogo", async () => {
    stubAi([good(missed.prompt)]);
    await expect(
      generateReinforcementQuestionsWithKeyClient([missed], "Plantas", aiKey),
    ).rejects.toThrow("perguntas novas");
  });

  it("CA06: desiste depois de 30 segundos", async () => {
    vi.useFakeTimers();
    const pending = withTimeout(new Promise<never>(() => {}));
    const assertion = expect(pending).rejects.toBeInstanceOf(
      ReinforcementTimeoutError,
    );
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
  });

  it("CA08: sem o baralho original não inventa alternativas", () => {
    expect(() =>
      buildReinforcementDeckFromSummary({
        summary,
        attentionStats: [missed],
      }),
    ).toThrow(OriginalQuestionUnavailableError);
  });

  it("CA10: o segundo clique durante a geração é ignorado", async () => {
    const run = createSingleFlight();
    let finish = () => {};
    const task = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const first = run(task);
    await run(task);
    expect(task).toHaveBeenCalledTimes(1);
    finish();
    await first;
    const again = run(task);
    expect(task).toHaveBeenCalledTimes(2);
    finish();
    await again;
  });

  it("CA11: com dois erros continua uma pergunta por conceito", async () => {
    const second = stat("q2", "Qual gás as plantas absorvem?");
    const { prompts } = stubAi([good("Nova 1?"), good("Nova 2?"), good("Nova 3?")]);
    const aiQuestions = await generateReinforcementQuestionsWithKeyClient(
      [missed, second],
      "Plantas",
      aiKey,
    );
    const deck = buildReinforcementDeckFromSummary({
      summary,
      attentionStats: [missed, second],
      originalDeck: deckWith(missed, second),
      aiQuestions,
    });
    expect(prompts.join("")).toContain("1 para cada conceito");
    expect(deck.questions.map((q) => q.prompt)).toEqual(["Nova 1?", "Nova 2?"]);
  });
});

describe("reforço de um jogo da biblioteca", () => {
  const match = {
    deckId: "deck_lib",
    lessonId: "lsn_lib",
    lessonTitle: "Fotossíntese",
    bnccCodes: [],
    questions: [
      {
        id: "q1",
        type: "multiple_choice",
        prompt: "O que a planta usa para produzir alimento?",
        options: [
          { id: "A", text: "Luz" },
          { id: "B", text: "Areia" },
        ],
        correctOptionId: "A",
        timeLimitSeconds: 30,
        points: 1000,
        confidence: "high",
      },
    ],
  } as unknown as MatchState;

  const reinforce = (state: MatchState) =>
    buildReinforcementDeckFromSummary({
      summary: {
        lessonTitle: state.lessonTitle,
        bnccCodes: [],
      } as unknown as GameSessionSummary,
      attentionStats: [stat("q1", "O que a planta usa?")],
      originalDeck: deckFromMatchState(state),
    });

  it("mantém o autor original", () => {
    const originalAuthor = { uid: "ana", name: "Ana Autora" };
    expect(reinforce({ ...match, originalAuthor }).originalAuthor).toEqual(originalAuthor);
  });

  it("não inventa autor em um jogo próprio", () => {
    expect(reinforce(match).originalAuthor).toBeUndefined();
  });
});

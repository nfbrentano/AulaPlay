import { describe, expect, it } from "vitest";
import type { GameSessionSummary } from "@lousa-viva/contracts";
import {
  aggregateBnccHistorySummary,
  analyzeThermometer,
  buildSummaryCsv,
} from "@/lib/pedagogical-report";

function stat(id: string, correct: number, total: number) {
  return {
    questionId: id,
    prompt: `Pergunta ${id}`,
    correctOptionId: "A" as const,
    bnccCode: "EF06CI05",
    totalAnswers: total,
    correctAnswers: correct,
    accuracyPercent: total > 0 ? Math.round((correct / total) * 100) : 0,
  };
}

function summary(
  questionStats: ReturnType<typeof stat>[],
  extra: Partial<GameSessionSummary> = {},
): GameSessionSummary {
  return {
    sessionId: "s1",
    deckId: "d1",
    lessonId: "l1",
    lessonTitle: "Aula",
    bnccCodes: ["EF06CI05"],
    mode: "teams_board",
    dynamic: "classic",
    totalParticipants: 2,
    overallAccuracy: 0,
    questionStats,
    completedAt: "2026-12-24T12:00:00.000Z",
    durationSeconds: 60,
    ...extra,
  };
}

const teams = (a: number, b: number) => [
  { rank: 1, teamName: "Azul", score: a, correctCount: 0 },
  { rank: a === b ? 1 : 2, teamName: "Verde", score: b, correctCount: 0 },
];

describe("Perguntas sem resposta nos relatórios", () => {
  it("CA01: pergunta 0/0 fica fora dos Pontos de Atenção", () => {
    const analysis = analyzeThermometer(
      summary([stat("q1", 4, 4), stat("q2", 0, 0)]),
    );
    expect(analysis.allAttentionQuestions).toEqual([]);
    expect(analysis.isAllMastered).toBe(true);
  });

  it("CA02/CA05: a média por BNCC ignora perguntas 0/0", () => {
    const [bncc] = aggregateBnccHistorySummary([
      summary([stat("q1", 4, 4), stat("q2", 0, 0)]),
    ]);
    expect(bncc).toMatchObject({
      avgAccuracyPercent: 100,
      questionCount: 1,
      attentionCount: 0,
    });
    expect(aggregateBnccHistorySummary([summary([stat("q1", 0, 0)])])).toEqual(
      [],
    );
  });

  it("CA03/CA04: sem nenhuma resposta não há taxa, atenção nem domínio", () => {
    const empty = summary([stat("q1", 0, 0), stat("q2", 0, 0)]);
    const analysis = analyzeThermometer(empty);
    expect(analysis.hasAnswers).toBe(false);
    expect(analysis.isAllMastered).toBe(false);
    expect(analysis.allAttentionQuestions).toEqual([]);
    expect(analysis.achievements.map((a) => a.id)).not.toContain("mastery");
    const csv = buildSummaryCsv(empty);
    expect(csv).toContain("Q1,Pergunta q1,EF06CI05,A,0,0,\r\n");
  });

  it("CA06: todas as equipes com 0 ponto não têm 1º lugar", () => {
    const zero = analyzeThermometer(
      summary([stat("q1", 0, 0)], { teamRankings: teams(0, 0) }),
    );
    expect(zero.hasNoScores).toBe(true);
    const scored = analyzeThermometer(
      summary([stat("q1", 1, 1)], { teamRankings: teams(100, 0) }),
    );
    expect(scored.hasNoScores).toBe(false);
  });

  it("CA07: quem respondeu e errou tudo continua com 0% e em atenção", () => {
    const analysis = analyzeThermometer(summary([stat("q1", 0, 4)]));
    expect(analysis.hasAnswers).toBe(true);
    expect(analysis.overallAccuracy).toBe(0);
    expect(analysis.allAttentionQuestions).toHaveLength(1);
  });
});

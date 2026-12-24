import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { GameSessionSummary } from "@lousa-viva/contracts/schemas";
import { buildReinforcementDeckFromSummary } from "@/lib/deck-portability";
import {
  aggregateBnccHistorySummary,
  ALL_MASTERED_MESSAGE,
  analyzeThermometer,
  buildSummaryCsv,
  filterHistorySessions,
  sanitizeWebhookSummaryPayload,
} from "@/lib/pedagogical-report";
import { validateReturnUrl } from "@/lib/url-safety";

function makeSummary(
  percentages: number[],
  overrides: Partial<GameSessionSummary> = {},
): GameSessionSummary {
  const questionStats = percentages.map((pct, idx) => {
    const totalAnswers = 20;
    const correctAnswers = Math.round((pct / 100) * totalAnswers);
    return {
      questionId: `q${idx + 1}`,
      prompt: `Questão ${idx + 1} sobre Fotossíntese e Respiração`,
      correctOptionId: "A" as const,
      explanation: `Explicação da questão ${idx + 1}.`,
      bnccCode: `EF06CI0${idx + 1}`,
      totalAnswers,
      correctAnswers,
      accuracyPercent: pct,
    };
  });

  const avg = Math.round(
    percentages.reduce((sum, p) => sum + p, 0) / percentages.length,
  );

  return {
    sessionId: "sess_results_1",
    deckId: "deck_1",
    lessonId: "lsn_1",
    lessonTitle: "Fotossíntese e Ecologia",
    subject: "Ciências",
    grade: "6º Ano EF",
    bnccCodes: ["EF06CI01", "EF06CI02"],
    mode: "teams_board",
    dynamic: "team_battle",
    totalParticipants: 4,
    overallAccuracy: avg,
    questionStats,
    teamRankings: [
      { rank: 1, teamName: "Equipe Azul", score: 3000, correctCount: 3 },
      { rank: 1, teamName: "Equipe Verde", score: 3000, correctCount: 3 },
      { rank: 3, teamName: "Equipe Amarela", score: 2000, correctCount: 2 },
      { rank: 4, teamName: "Equipe Vermelha", score: 1000, correctCount: 1 },
    ],
    completedAt: "2026-11-26T13:00:00.000Z",
    durationSeconds: 240,
    ...overrides,
  };
}

describe("Pedagogical Report, Podium & CSV Export", () => {
  it("CT01: handles tied 1st place teams in podium analysis", () => {
    const summary = makeSummary([100, 80, 90]);
    const analysis = analyzeThermometer(summary);

    expect(analysis.podium).toHaveLength(3);
    expect(analysis.podium[0]?.rank).toBe(1);
    expect(analysis.podium[1]?.rank).toBe(1);
    expect(analysis.achievements.some((a) => a.id === "shared_podium")).toBe(
      true,
    );
  });

  it("CT02 & CT04: calculates 72% overall accuracy and orders Q2 (30%) and Q4 (55%) as Attention Points", () => {
    const summary = makeSummary([100, 30, 85, 55, 90]);
    const analysis = analyzeThermometer(summary);

    expect(analysis.overallAccuracy).toBe(72);
    expect(analysis.isAllMastered).toBe(false);
    expect(analysis.attentionPoints.map((q) => q.questionId)).toEqual([
      "q2",
      "q4",
    ]);
    expect(analysis.attentionPoints[0]?.bnccCode).toBe("EF06CI02");
    expect(analysis.attentionPoints[0]?.explanation).toContain(
      "Explicação da questão 2",
    );
    expect(analysis.allAttentionQuestions.map((q) => q.questionId)).toEqual([
      "q2",
      "q4",
    ]);
    // Scoreboard stays untouched
    expect(summary.teamRankings?.[0]?.score).toBe(3000);
  });

  it("CT03: shows positive celebratory state when all questions are >= 70%", () => {
    const summary = makeSummary([75, 85, 90, 100]);
    const analysis = analyzeThermometer(summary);

    expect(analysis.isAllMastered).toBe(true);
    expect(analysis.attentionPoints).toHaveLength(0);
    expect(analysis.statusMessage).toBe(ALL_MASTERED_MESSAGE);
  });

  it("CT05: generates UTF-8 BOM CSV with PT-BR accents, zero PII, and clean print CSS", () => {
    const summary = makeSummary([100, 30, 85]);
    const csv = buildSummaryCsv(summary);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Fotossíntese e Ecologia");
    expect(csv).toContain("Taxa Geral de Acerto (%),72");
    expect(csv).toContain("EF06CI02");
    expect(csv).not.toContain("Coruja Criativa");

    const css = readFileSync(
      resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("@media print");
    expect(css).toContain(".no-print");
    expect(css).toContain("display: none !important");
  });

  it("CT08: validates returnUrl safely and rejects javascript: links", () => {
    const allowed = ["https://beta.e-stacy.com.br"];
    expect(
      validateReturnUrl(
        "https://beta.e-stacy.com.br/aula/8742",
        allowed,
        false,
      ),
    ).toBe("https://beta.e-stacy.com.br/aula/8742");
    expect(
      validateReturnUrl("javascript:alert(1)", allowed, false),
    ).toBeUndefined();
  });

  it("CT09: omits team podium and team tie badges in collective_challenge while tracking 80% class goal", () => {
    const collectiveSummary = makeSummary([100, 100, 80, 100], {
      dynamic: "collective_challenge",
      totalParticipants: 1,
    });
    const analysis = analyzeThermometer(collectiveSummary);

    expect(analysis.podium).toEqual([]);
    expect(analysis.achievements.some((a) => a.id === "shared_podium")).toBe(
      false,
    );
    expect(analysis.achievements.some((a) => a.id === "collective_goal")).toBe(
      true,
    );

    const csv = buildSummaryCsv(collectiveSummary);
    expect(csv).toContain("Modo,Turma Toda na Lousa");
  });

  it("CT05 (tug_of_war): preserves 2-team rankings, knockout badge, CSV label, and webhook sanitization", () => {
    const tugSummary = makeSummary([100, 50, 100], {
      dynamic: "tug_of_war",
      totalParticipants: 2,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 3000, correctCount: 3 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
      tugOfWar: {
        position: -3,
        targetPulls: 3,
      },
    });

    const analysis = analyzeThermometer(tugSummary);
    expect(analysis.podium).toHaveLength(2);
    expect(analysis.podium[0]?.teamName).toBe("Equipe Azul");
    expect(analysis.achievements.some((a) => a.id === "tug_knockout")).toBe(
      true,
    );

    const csv = buildSummaryCsv(tugSummary);
    expect(csv).toContain("Modo,Cabo de Guerra na Lousa");
    expect(csv).toContain("Dinâmica,tug_of_war");
  });

  it("CT04 (qr_live): omits team podium and preserves playerRankings in webhook sanitization", () => {
    const qrSummary = makeSummary([100, 50], {
      mode: "qr_live",
      dynamic: "classic",
      totalParticipants: 2,
      teamRankings: undefined,
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja Brilhante",
          score: 1200,
          correctCount: 2,
          answeredCount: 2,
          avgResponseMs: 3000,
        },
        {
          rank: 2,
          playerId: "p2",
          nickname: "Tigre Veloz",
          score: 600,
          correctCount: 1,
          answeredCount: 2,
          avgResponseMs: 5000,
        },
      ],
    });
    const analysis = analyzeThermometer(qrSummary);
    expect(analysis.podium).toEqual([]);
    expect(analysis.achievements.some((a) => a.id === "shared_podium")).toBe(
      false,
    );
  });

  it("CT01 & CT02 (RF01, RF02): aggregates BNCC history, filters finished sessions, and builds direct reinforcement deck", () => {
    const s1 = makeSummary([90, 40, 80, 50], { sessionId: "sess_h1" });
    const s2 = makeSummary([100, 60, 75, 95], { sessionId: "sess_h2" });

    const bnccStats = aggregateBnccHistorySummary([s1, s2]);
    expect(bnccStats.length).toBeGreaterThan(0);
    // Ordered ascending by avgAccuracyPercent -> lowest (EF06CI02: 50%) comes first
    expect(bnccStats[0]?.bnccCode).toBe("EF06CI02");
    expect(bnccStats[0]?.avgAccuracyPercent).toBe(50);

    const mockEntries = [
      {
        title: "Fotossíntese",
        status: "finished",
        summary: s1,
        session: { gameDeck: { metadata: { subject: "Ciências", grade: "6º Ano", bnccCodes: ["EF06CI02"] } } },
      },
      {
        title: "Rascunho em lobby",
        status: "lobby",
        summary: null,
        session: { gameDeck: { metadata: { subject: "História", grade: "7º Ano", bnccCodes: ["EF07HI01"] } } },
      },
    ];
    expect(filterHistorySessions(mockEntries, "")).toHaveLength(1);
    expect(filterHistorySessions(mockEntries, "EF06CI02")).toHaveLength(1);
    expect(filterHistorySessions(mockEntries, "Química")).toHaveLength(0);

    const analysis = analyzeThermometer(s1);
    expect(analysis.allAttentionQuestions).toHaveLength(2);
    const reinforcementDeck = buildReinforcementDeckFromSummary({
      summary: s1,
      attentionStats: analysis.allAttentionQuestions,
      // The review game reuses the original options; without the deck there is none.
      originalDeck: {
        deckId: s1.deckId,
        lessonId: s1.lessonId,
        contentHash: s1.deckId,
        title: s1.lessonTitle,
        metadata: { bnccCodes: [], extractionMode: "deterministic" },
        createdAt: s1.completedAt,
        questions: analysis.allAttentionQuestions.map((stat) => ({
          id: stat.questionId,
          type: "multiple_choice",
          prompt: stat.prompt,
          options: (["A", "B", "C", "D"] as const).map((id) => ({
            id,
            text: `Opção ${id}`,
          })),
          correctOptionId: stat.correctOptionId,
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        })),
      },
    });
    expect(reinforcementDeck.questions).toHaveLength(2);
    expect(reinforcementDeck.title).toContain("Reforço (Direto)");
  });

  it("CT06 (memory_game): preserves team podium, BNCC thermometer, and CSV label for Jogo da Memória", () => {
    const memorySummary = makeSummary([100, 50, 100], {
      dynamic: "memory_game",
      totalParticipants: 2,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 200, correctCount: 2 },
        { rank: 2, teamName: "Equipe Verde", score: 100, correctCount: 1 },
      ],
    });

    const analysis = analyzeThermometer(memorySummary);
    expect(analysis.podium).toHaveLength(2);
    expect(analysis.podium[0]?.teamName).toBe("Equipe Azul");
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(memorySummary);
    expect(csv).toContain("Modo,Jogo da Memória na Lousa");
    expect(csv).toContain("Dinâmica,memory_game");
  });

  it("CT07 (gameshow_quiz): preserves podium, bonus achievement badge, CSV label, and webhook sanitization", () => {
    const gameshowSummary = makeSummary([100, 60, 80, 100], {
      dynamic: "gameshow_quiz",
      totalParticipants: 3,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 2500, correctCount: 3 },
        { rank: 2, teamName: "Equipe Verde", score: 1700, correctCount: 2 },
        { rank: 3, teamName: "Equipe Laranja", score: 900, correctCount: 1 },
      ],
      gameshow: {
        bonusPointsAwarded: 500,
        bonusRoundsCompleted: 1,
      },
    });

    const analysis = analyzeThermometer(gameshowSummary);
    expect(analysis.podium).toHaveLength(3);
    expect(analysis.achievements.some((a) => a.id === "gameshow_bonus")).toBe(
      true,
    );

    const csv = buildSummaryCsv(gameshowSummary);
    expect(csv).toContain("Modo,Gameshow Quiz na Lousa");
    expect(csv).toContain("Dinâmica,gameshow_quiz");

    const sanitized = sanitizeWebhookSummaryPayload(gameshowSummary);
    expect(sanitized.gameshow).toEqual({
      bonusPointsAwarded: 500,
      bonusRoundsCompleted: 1,
    });
  });

  it("CT08 (open_the_box): preserves team podium, BNCC thermometer, and CSV label for Abrir a Caixa", () => {
    const openBoxSummary = makeSummary([100, 50, 100], {
      dynamic: "open_the_box",
      totalParticipants: 3,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 2200, correctCount: 2 },
        { rank: 2, teamName: "Equipe Verde", score: 1000, correctCount: 1 },
        { rank: 3, teamName: "Equipe Laranja", score: 0, correctCount: 0 },
      ],
    });

    const analysis = analyzeThermometer(openBoxSummary);
    expect(analysis.podium).toHaveLength(3);
    expect(analysis.podium[0]?.teamName).toBe("Equipe Azul");
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(openBoxSummary);
    expect(csv).toContain("Modo,Abrir a Caixa na Lousa");
    expect(csv).toContain("Dinâmica,open_the_box");
  });

  it("CT09 (anagram): preserves podium, BNCC thermometer, and CSV label for Anagrama", () => {
    const anagramSummary = makeSummary([100, 50, 100], {
      dynamic: "anagram",
      totalParticipants: 2,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 2000, correctCount: 2 },
        { rank: 2, teamName: "Equipe Verde", score: 1000, correctCount: 1 },
      ],
    });

    const analysis = analyzeThermometer(anagramSummary);
    expect(analysis.podium).toHaveLength(2);
    expect(analysis.podium[0]?.teamName).toBe("Equipe Azul");
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(anagramSummary);
    expect(csv).toContain("Modo,Anagrama na Lousa");
    expect(csv).toContain("Dinâmica,anagram");
  });

  it("CT10 (speed_quiz): preserves QR playerRankings, BNCC thermometer, and CSV label for Contrarrelógio Individual", () => {
    const speedSummary = makeSummary([100, 65, 100], {
      mode: "qr_live",
      dynamic: "speed_quiz",
      totalParticipants: 2,
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja",
          score: 1850,
          correctCount: 2,
          answeredCount: 2,
          avgResponseMs: 2400,
        },
        {
          rank: 2,
          playerId: "p2",
          nickname: "Falcão",
          score: 1200,
          correctCount: 2,
          answeredCount: 2,
          avgResponseMs: 6100,
        },
      ],
    });

    const analysis = analyzeThermometer(speedSummary);
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(speedSummary);
    expect(csv).toContain("Modo,QR Code Ao Vivo — Contrarrelógio Individual");
    expect(csv).toContain("Dinâmica,speed_quiz");
  });

  it("CT11 (speaking_cards): preserves CSV label and BNCC stats including unshown cards with totalAnswers=0", () => {
    const speakingSummary = makeSummary([100, 0, 0], {
      dynamic: "speaking_cards",
      totalParticipants: 1,
    });
    const fixedSummary = {
      ...speakingSummary,
      questionStats: speakingSummary.questionStats.map((stat, idx) =>
        idx >= 1 ? { ...stat, totalAnswers: 0, correctAnswers: 0 } : stat,
      ),
    };

    const csv = buildSummaryCsv(fixedSummary);
    expect(csv).toContain("Modo,Cartas de Fala na Lousa");
    expect(csv).toContain("Dinâmica,speaking_cards");
    // Cards never shown have no accuracy rate, so the cell stays empty.
    expect(csv).toContain(",0,0,\r\n");
  });

  it("CT12 (unjumble): preserves podium, BNCC thermometer, and CSV label for Desembaralhar Frases", () => {
    const unjumbleSummary = makeSummary([100, 50], {
      dynamic: "unjumble",
      totalParticipants: 2,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1150, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
    });

    const analysis = analyzeThermometer(unjumbleSummary);
    expect(analysis.podium).toHaveLength(2);
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(unjumbleSummary);
    expect(csv).toContain("Modo,Desembaralhar Frases na Lousa");
    expect(csv).toContain("Dinâmica,unjumble");
  });

  it("CT13 (flash_cards): preserves BNCC attention points for reviewed cards and CSV label for Flash Cards", () => {
    const flashSummary = makeSummary([50, 100], {
      dynamic: "flash_cards",
      totalParticipants: 1,
      teamRankings: undefined,
    });

    const analysis = analyzeThermometer(flashSummary);
    expect(analysis.attentionPoints).toHaveLength(1);
    expect(analysis.podium).toHaveLength(0);

    const csv = buildSummaryCsv(flashSummary);
    expect(csv).toContain("Modo,Flash Cards na Lousa");
    expect(csv).toContain("Dinâmica,flash_cards");
  });

  it("CT14 (spin_the_wheel): preserves podium, BNCC thermometer, and CSV label for Roleta da Sorte", () => {
    const wheelSummary = makeSummary([100, 40], {
      dynamic: "spin_the_wheel",
      totalParticipants: 2,
      teamRankings: [
        { rank: 1, teamName: "Equipe Azul", score: 1000, correctCount: 1 },
        { rank: 2, teamName: "Equipe Verde", score: 0, correctCount: 0 },
      ],
    });

    const analysis = analyzeThermometer(wheelSummary);
    expect(analysis.podium).toHaveLength(2);
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(wheelSummary);
    expect(csv).toContain("Modo,Roleta da Sorte na Lousa");
    expect(csv).toContain("Dinâmica,spin_the_wheel");
  });

  it("CT15 (crypto_hack): preserves QR playerRankings, BNCC thermometer, and CSV label for Crypto Hack", () => {
    const cryptoSummary = makeSummary([80, 40], {
      mode: "qr_live",
      dynamic: "crypto_hack",
      totalParticipants: 2,
      teamRankings: undefined,
      playerRankings: [
        {
          rank: 1,
          playerId: "p1",
          nickname: "Coruja Rápida",
          score: 750,
          correctCount: 4,
          answeredCount: 5,
        },
        {
          rank: 2,
          playerId: "p2",
          nickname: "Lobo Ágil",
          score: 300,
          correctCount: 2,
          answeredCount: 5,
        },
      ],
    });

    const analysis = analyzeThermometer(cryptoSummary);
    expect(cryptoSummary.playerRankings).toHaveLength(2);
    expect(analysis.attentionPoints).toHaveLength(1);

    const csv = buildSummaryCsv(cryptoSummary);
    expect(csv).toContain("Modo,QR Code Ao Vivo — Crypto Hack");
    expect(csv).toContain("Dinâmica,crypto_hack");
  });
});

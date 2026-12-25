import { describe, expect, it } from "vitest";
import {
  buildTeamStandings,
  countsInTeam,
  findLiveTeam,
  getLiveTeams,
  hasEnoughTeams,
  pickSmallestTeam,
  planShuffle,
  type TeamMember,
} from "@/lib/live-room-teams";
import {
  buildLiveRoomSummary,
  type LiveRoomAnswerDoc,
  type LiveRoomHostPayload,
  type LiveRoomPlayerDoc,
} from "@/lib/live-room-firestore";
import {
  analyzeThermometer,
  sanitizeWebhookSummaryPayload,
} from "@/lib/pedagogical-report";

const member = (
  playerId: string,
  teamId: string | null,
  score: number,
  extra: Partial<TeamMember> = {},
): TeamMember => ({
  playerId,
  teamId,
  score,
  correctCount: score > 0 ? 1 : 0,
  answeredCount: 1,
  kicked: false,
  ...extra,
});

describe("sorteio de equipes", () => {
  it("CA01: cada equipe tem nome, cor e símbolo próprios nos dois idiomas", () => {
    for (const locale of ["pt-BR", "en-US"]) {
      const teams = getLiveTeams(6, locale);
      for (const key of ["name", "color", "symbol"] as const) {
        expect(new Set(teams.map((t) => t[key])).size).toBe(6);
      }
    }
    expect(findLiveTeam("team_2", "en-US")?.name).toBe("Green Team");
    expect(findLiveTeam("team_9", "en-US")).toBeNull();
  });

  it("CA03: entradas em sequência nunca diferem em mais de 1", () => {
    const sizes = [0, 0, 0, 0];
    for (let i = 0; i < 30; i += 1) {
      sizes[pickSmallestTeam(sizes)]! += 1;
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it("CA05: sortear de novo redistribui todos de forma equilibrada", () => {
    const ids = Array.from({ length: 23 }, (_, i) => `p${i}`);
    for (let round = 0; round < 5; round += 1) {
      const { assignments, sizes } = planShuffle(ids, 4);
      expect(assignments.size).toBe(23);
      expect([...sizes].sort()).toEqual([5, 6, 6, 6]);
    }
  });

  it("CA06: começa só com duas equipes com alunos", () => {
    expect(hasEnoughTeams([])).toBe(false);
    expect(hasEnoughTeams([member("a", "team_1", 0)])).toBe(false);
    const two = [member("a", "team_1", 0), member("b", "team_2", 0)];
    expect(hasEnoughTeams(two)).toBe(true);
    expect(buildTeamStandings(two, 4)).toHaveLength(2);
  });
});

describe("placar das equipes", () => {
  it("CA10 e CA11: média arredondada, empate na mesma posição, zero conta", () => {
    const players = [
      member("a", "team_1", 900),
      member("b", "team_1", 600),
      member("c", "team_1", 0, { answeredCount: 0 }),
      member("d", "team_2", 700),
      member("e", "team_2", 300),
      member("f", "team_3", 100),
    ];
    const standings = buildTeamStandings(players, 4);
    expect(standings.map((s) => [s.teamId, s.score, s.rank])).toEqual([
      ["team_1", 500, 1],
      ["team_2", 500, 1],
      ["team_3", 100, 3],
    ]);
    expect(standings[0]?.correctCount).toBe(2);
    expect(buildTeamStandings(players, 4)).toEqual(standings);
  });

  it("CA12: quem sai respondendo continua; removido ou sem resposta sai", () => {
    const answered = member("a", "team_1", 500, { left: true });
    const silent = member("b", "team_1", 0, { left: true, answeredCount: 0 });
    const kicked = member("c", "team_1", 900, { kicked: true });
    expect(countsInTeam(answered)).toBe(true);
    expect(countsInTeam(silent)).toBe(false);
    // The answer is already known, but the totals are not saved yet.
    expect(countsInTeam(silent, new Set(["b"]))).toBe(true);
    expect(countsInTeam(kicked)).toBe(false);
  });
});

const host: LiveRoomHostPayload = {
  pin: "123456",
  sessionId: "s1",
  deckId: "d1",
  lessonId: "l1",
  title: "Aula",
  bnccCodes: [],
  pacingMode: "live_sync",
  allowCustomName: false,
  totalGames: 1,
  questions: [
    {
      id: "q1",
      type: "multiple_choice",
      prompt: "Pergunta",
      options: [
        { id: "A", text: "a" },
        { id: "B", text: "b" },
      ],
      correctOptionId: "A",
      points: 100,
      timeLimitSeconds: 30,
    },
  ],
} as unknown as LiveRoomHostPayload;

const player = (id: string, teamId: string, score: number) =>
  ({
    ...member(id, teamId, score),
    nickname: `Aluno ${id}`,
    streak: 0,
    totalResponseMs: 1000,
    lastFeedback: null,
    joinedAtMs: 0,
  }) as LiveRoomPlayerDoc;

const answer = (playerId: string): LiveRoomAnswerDoc => ({
  answerId: `${playerId}_q1`,
  playerId,
  questionId: "q1",
  optionId: "A",
  responseMs: 1000,
  submittedAtMs: 1,
});

describe("relatório em equipes", () => {
  const params = {
    host,
    players: [player("a", "team_1", 400), player("b", "team_2", 200)],
    answers: [answer("a"), answer("b")],
    startedAtMs: null,
    completedAt: new Date("2026-01-01T00:00:00Z"),
  };

  it("CA15: guarda o pódio e a equipe de cada aluno, com o mesmo Termômetro", () => {
    const teams = buildLiveRoomSummary({ ...params, teamCount: 4 });
    const individual = buildLiveRoomSummary(params);
    expect(teams.teamRankings?.map((t) => [t.teamName, t.score])).toEqual([
      ["Equipe Azul", 400],
      ["Equipe Verde", 200],
    ]);
    expect(teams.playerRankings?.map((p) => p.teamId)).toEqual(["team_1", "team_2"]);
    expect(teams.questionStats).toEqual(individual.questionStats);
    expect(analyzeThermometer(teams).podium).toHaveLength(2);
    expect(sanitizeWebhookSummaryPayload(teams)).toEqual(teams);
  });

  it("CA18: sala individual continua sem equipes", () => {
    const summary = buildLiveRoomSummary(params);
    expect(summary.teamRankings).toBeUndefined();
    expect(summary.playerRankings?.[0]?.teamId).toBeUndefined();
    expect(analyzeThermometer(summary).podium).toEqual([]);
  });
});

import type { GameSessionTeamRanking } from "@lousa-viva/contracts";
import { TEAM_PRESETS } from "./game-engine";

/** Team mode of the QR Code room: pure rules, no Firestore. */

export const MIN_LIVE_TEAMS = 2;
export const MAX_LIVE_TEAMS = 6;
export const DEFAULT_LIVE_TEAMS = 4;
/** The teacher screen follows at most this many student records (Firestore rules). */
export const LIVE_ROOM_PLAYER_LIMIT = 200;

/** A symbol per team, so that teams never depend on color alone. */
const SYMBOLS = ["●", "▲", "■", "◆", "★", "✚"] as const;

const EN_NAMES = [
  "Blue Team",
  "Green Team",
  "Orange Team",
  "Magenta Team",
  "Purple Team",
  "Indigo Team",
] as const;

export interface LiveTeam {
  id: string;
  name: string;
  color: string;
  symbol: string;
}

export function getLiveTeams(teamCount: number, locale: string): LiveTeam[] {
  return TEAM_PRESETS.slice(0, teamCount).map((preset, index) => ({
    id: preset.id,
    name: locale === "en-US" ? EN_NAMES[index]! : preset.name,
    color: preset.color,
    symbol: SYMBOLS[index]!,
  }));
}

export function findLiveTeam(
  teamId: string | null | undefined,
  locale: string,
): LiveTeam | null {
  return (
    getLiveTeams(MAX_LIVE_TEAMS, locale).find((team) => team.id === teamId) ??
    null
  );
}

export function parseTeamCount(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_LIVE_TEAMS &&
    value <= MAX_LIVE_TEAMS
    ? value
    : null;
}

export function teamIndex(teamId: string | null | undefined): number {
  return TEAM_PRESETS.findIndex((preset) => preset.id === teamId);
}

export function teamIdAt(index: number): string {
  return TEAM_PRESETS[index]!.id;
}

/** One of the teams with the fewest students, chosen at random among them. */
export function pickSmallestTeam(
  sizes: readonly number[],
  random: () => number = Math.random,
): number {
  const smallest = Math.min(...sizes);
  const candidates = sizes.flatMap((size, index) =>
    size === smallest ? [index] : [],
  );
  return candidates[Math.floor(random() * candidates.length)]!;
}

/** Draws every student again. Team sizes differ by one at most. */
export function planShuffle(
  playerIds: readonly string[],
  teamCount: number,
  random: () => number = Math.random,
): { assignments: Map<string, number>; sizes: number[] } {
  const sizes = Array<number>(teamCount).fill(0);
  const assignments = new Map<string, number>();
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  for (const playerId of shuffled) {
    const index = pickSmallestTeam(sizes, random);
    assignments.set(playerId, index);
    sizes[index]! += 1;
  }
  return { assignments, sizes };
}

export interface TeamMember {
  playerId: string;
  teamId?: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  kicked: boolean;
  left?: boolean;
}

/**
 * Who counts in the average: everyone in a team, except students removed by the
 * teacher and students who left without answering anything.
 */
export function countsInTeam(
  player: TeamMember,
  answeredIds?: ReadonlySet<string>,
): boolean {
  if (player.kicked || teamIndex(player.teamId) < 0) return false;
  if (!player.left) return true;
  return player.answeredCount > 0 || Boolean(answeredIds?.has(player.playerId));
}

export interface LiveTeamStanding {
  teamId: string;
  rank: number;
  /** Rounded average of the members' points. */
  score: number;
  correctCount: number;
  members: number;
}

/** Empty teams are left out; equal shown scores share the position. */
export function buildTeamStandings(
  players: readonly TeamMember[],
  teamCount: number,
  answeredIds?: ReadonlySet<string>,
): LiveTeamStanding[] {
  const members = players.filter((p) => countsInTeam(p, answeredIds));
  const standings = getLiveTeams(teamCount, "pt-BR")
    .map((team) => {
      const own = members.filter((p) => p.teamId === team.id);
      const total = own.reduce((sum, p) => sum + p.score, 0);
      return {
        teamId: team.id,
        rank: 1,
        score: own.length > 0 ? Math.round(total / own.length) : 0,
        correctCount: own.reduce((sum, p) => sum + p.correctCount, 0),
        members: own.length,
      };
    })
    .filter((standing) => standing.members > 0)
    // Stable sort: tied teams keep the order of the team list.
    .sort((a, b) => b.score - a.score);
  return standings.map((standing) => ({
    ...standing,
    rank: standings.findIndex((s) => s.score === standing.score) + 1,
  }));
}

export function toSessionTeamRankings(
  standings: readonly LiveTeamStanding[],
  locale: string,
): GameSessionTeamRanking[] {
  return standings.map((standing) => ({
    rank: standing.rank,
    teamId: standing.teamId,
    teamName: findLiveTeam(standing.teamId, locale)!.name,
    score: standing.score,
    correctCount: standing.correctCount,
  }));
}

/** The match only starts with students in at least two teams. */
export function hasEnoughTeams(players: readonly TeamMember[]): boolean {
  const teams = new Set(
    players
      .filter((p) => !p.kicked && !p.left && teamIndex(p.teamId) >= 0)
      .map((p) => p.teamId),
  );
  return teams.size >= MIN_LIVE_TEAMS;
}

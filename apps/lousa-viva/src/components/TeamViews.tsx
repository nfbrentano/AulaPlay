"use client";

import { useLocale } from "@/components/LocaleProvider";
import { Field, GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import {
  countsInTeam,
  findLiveTeam,
  getLiveTeams,
  type LiveTeam,
} from "@/lib/live-room-teams";
import type { LiveRoomPlayerDoc } from "@/lib/live-room-firestore";

/** Name and symbol, so the team is recognized without its color. */
export function TeamBadge({ team }: { team: LiveTeam }) {
  return (
    <span
      className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold text-white"
      style={{ backgroundColor: team.color }}
    >
      <span aria-hidden="true">{team.symbol}</span>
      <span className="truncate">{team.name}</span>
    </span>
  );
}

export interface TeamBoardEntry {
  teamId?: string;
  /** Used when the record has no known team id. */
  teamName?: string;
  rank: number;
  score: number;
  correctCount: number;
  members?: number;
}

export function TeamStandingsBoard({
  standings,
  highlightTeamId,
  answered,
  noPoints = false,
}: {
  standings: readonly TeamBoardEntry[];
  highlightTeamId?: string | null;
  /** Students of each team who already answered (teacher screen only). */
  answered?: ReadonlyMap<string, number>;
  /** Nobody scored: there is no 1st place. */
  noPoints?: boolean;
}) {
  const { locale, t, formatNumber } = useLocale();
  if (standings.length === 0) return null;
  return (
    <ol aria-label={t.teams.standingsTitle} className="w-full space-y-2 text-left">
      {standings.map((entry) => {
        const team = findLiveTeam(entry.teamId, locale);
        const own = Boolean(entry.teamId) && entry.teamId === highlightTeamId;
        return (
          <li
            key={entry.teamId ?? entry.teamName}
            aria-current={own ? "true" : undefined}
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 bg-arena-surface px-3 py-2 ${
              own ? "border-primary" : "border-line"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="font-mono text-base font-black">
                {noPoints ? "–" : `#${entry.rank}`}
              </span>
              {team ? (
                <TeamBadge team={team} />
              ) : (
                <span className="truncate text-sm font-bold">{entry.teamName}</span>
              )}
              {own && (
                <span className="text-xs font-bold text-content-muted">
                  {t.teams.yourTeamTag}
                </span>
              )}
            </span>
            <span className="ml-auto flex items-center gap-3">
              {answered && entry.teamId && entry.members !== undefined && (
                <span className="text-xs font-semibold text-content-muted">
                  {formatMessage(t.teams.answeredCount, {
                    answered: answered.get(entry.teamId) ?? 0,
                    total: entry.members,
                  })}
                </span>
              )}
              <span className="font-mono text-lg font-black">
                {formatNumber(entry.score)} {t.common.pts}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Students grouped by team, with the teacher actions. No points are shown. */
export function TeamRoster({
  players,
  teamCount,
  disabled = false,
  onMove,
  onRemove,
}: {
  players: readonly LiveRoomPlayerDoc[];
  teamCount: number;
  disabled?: boolean;
  /** Absent once the match has started. */
  onMove?: (playerId: string, teamId: string) => void;
  onRemove: (playerId: string) => void;
}) {
  const { locale, t } = useLocale();
  const teams = getLiveTeams(teamCount, locale);
  const present = players.filter((p) => !p.kicked && !p.left);
  const waiting = players.filter(
    (p) => !p.kicked && !p.left && !countsInTeam(p),
  );
  const groups = [
    ...teams.map((team) => ({
      key: team.id,
      team,
      members: present.filter((p) => p.teamId === team.id),
    })),
    ...(waiting.length > 0
      ? [{ key: "waiting", team: null, members: waiting }]
      : []),
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map((group) => (
        <section
          key={group.key}
          aria-label={group.team?.name ?? t.teams.waitingGroup}
          className="rounded-xl border border-line p-3"
        >
          <h3 className="flex items-center justify-between gap-2 text-sm font-bold">
            {group.team ? (
              <TeamBadge team={group.team} />
            ) : (
              <span>{t.teams.waitingGroup}</span>
            )}
            <span className="font-mono">{group.members.length}</span>
          </h3>
          <ul className="mt-2 space-y-2">
            {group.members.map((player) => (
              <li key={player.playerId} className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
                <span className="w-full min-w-0 truncate text-sm font-bold">
                  {player.nickname}
                </span>
                {onMove && group.team && (
                  <Field
                    className="min-w-0 flex-1"
                    label={formatMessage(t.teams.moveLabel, {
                      name: player.nickname,
                    })}
                    labelHidden
                  >
                    {(control) => (
                      <select
                        {...control}
                        value={group.team.id}
                        disabled={disabled}
                        onChange={(e) => onMove(player.playerId, e.target.value)}
                        className={`${control.className ?? ""} min-h-11 text-xs font-semibold`}
                      >
                        {teams.map((team) => (
                          <option key={team.id} value={team.id}>
                            {team.symbol} {team.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                )}
                <GameButton
                  variant="danger"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onRemove(player.playerId)}
                  aria-label={formatMessage(t.liveRoom.removePlayerTitle, {
                    name: player.nickname,
                  })}
                  className="min-h-11 shrink-0"
                >
                  {t.common.remove}
                </GameButton>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

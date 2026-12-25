"use client";

import type { TeamState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { GameScoreBoard } from "@/components/game";
import { ArrowRightIcon, GameButton } from "@/components/ui";

interface ArenaScoreboardViewProps {
  isCollective: boolean;
  isGameshow: boolean;
  collectivePercent: number;
  collectiveCorrectTotal: number;
  collectiveTotal: number;
  teams: TeamState[];
  onAdvance: () => void;
}

export function ArenaScoreboardView({
  isCollective,
  isGameshow,
  collectivePercent,
  collectiveCorrectTotal,
  collectiveTotal,
  teams,
  onAdvance,
}: ArenaScoreboardViewProps) {
  const { t, formatNumber } = useLocale();

  const sortedTeams = [...teams]
    .sort((a, b) => b.score - a.score)
    .map((team, rankIdx) => ({
      id: team.id,
      name: team.name,
      color: team.color,
      rank: rankIdx + 1,
      scoreText: `${formatNumber(team.score)} ${t.common.pts}`,
    }));

  return (
    <main id="main" className="mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage flex-1 flex-col items-center justify-center gap-5 sm:gap-6 px-4 py-5 sm:px-8 sm:py-6 min-h-0">
      {isCollective ? (
        <>
          <h2 className="text-center text-2xl sm:text-3xl font-extrabold lg:text-4xl">
            {t.arena.collectiveScoreboardTitle}
          </h2>
          <div
            style={{
              backgroundColor: "var(--arena-surface)",
              borderColor: "var(--arena-border)",
            }}
            className="w-full max-w-2xl rounded-2xl border p-5 sm:p-6 text-center shadow-sm"
          >
            <p className="font-mono text-4xl sm:text-5xl font-black text-emerald-600">
              {collectivePercent}%
            </p>
            <p className="mt-2 text-sm sm:text-base font-semibold">
              {formatMessage(t.arena.collectiveScoreboardDetail, {
                correct: collectiveCorrectTotal,
                total: collectiveTotal,
              })}
            </p>
            <progress
              className="collective-progress mt-4"
              max={100}
              value={collectivePercent}
              aria-label={t.arena.collectiveProgressAria}
            />
          </div>
        </>
      ) : (
        <>
          <h2 className="text-center text-2xl sm:text-3xl font-extrabold lg:text-4xl">
            {isGameshow
              ? t.arena.gameshowScoreboardTitle
              : t.arena.partialScoreboardTitle}
          </h2>
          <GameScoreBoard variant="ranking" teams={sortedTeams} />
        </>
      )}
      <GameButton
        variant="primary"
        size="lg"
        rightIcon={<ArrowRightIcon />}
        onClick={onAdvance}
        className="w-full sm:w-auto px-8 py-3.5 sm:text-lg"
      >
        {t.arena.nextQuestionArrow}
      </GameButton>
    </main>
  );
}

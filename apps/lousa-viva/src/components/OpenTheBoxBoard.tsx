"use client";

import type { OpenBoxEntry, OpenBoxBoardState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import {
  GameBoardGrid,
  GameFeedbackBanner,
  GameScoreBoard,
  GameStatusBar,
  GiftBoxIcon,
  TrophySparkIcon,
} from "@/components/game";
import { CheckIcon, CloseIcon } from "@/components/ui";

interface OpenTheBoxBoardProps {
  board: OpenBoxBoardState;
  teams: Array<{
    id: string;
    name: string;
    color: string;
    score: number;
    correctCount: number;
  }>;
  phase: string;
  onSelectBox: (boxNumber: number) => void;
}

function BoxTile({
  box,
  disabled,
  onSelect,
}: {
  box: OpenBoxEntry;
  disabled: boolean;
  onSelect: () => void;
}) {
  const { t } = useLocale();
  const bonusLabel =
    box.bonusType === "plus_200"
      ? t.boards.openBoxPlus200
      : box.bonusType === "double"
        ? t.boards.openBoxDouble
        : null;
  const interactable = !box.opened && !disabled;

  return (
    <button
      type="button"
      aria-label={
        box.opened
          ? box.answeredCorrectly === undefined
            ? formatMessage(t.boards.openBoxAlreadyAria, { num: box.boxNumber })
            : box.answeredCorrectly
              ? formatMessage(t.boards.openBoxAlreadyRightAria, {
                  num: box.boxNumber,
                })
              : formatMessage(t.boards.openBoxAlreadyWrongAria, {
                  num: box.boxNumber,
                })
          : formatMessage(t.boards.openBoxOpenAria, { num: box.boxNumber })
      }
      aria-disabled={box.opened || disabled}
      disabled={!interactable}
      onClick={interactable ? onSelect : undefined}
      className={`open-box-tile group relative flex min-h-[92px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-4 p-2 text-center shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:min-h-[112px] ${
        box.opened
          ? "border-slate-300 bg-slate-100 text-slate-500 opacity-70 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
          : "border-amber-500 bg-amber-100 text-amber-950 hover:-translate-y-0.5 hover:border-amber-600 hover:shadow-md dark:border-amber-500/80 dark:bg-amber-950/60 dark:text-amber-100"
      }`}
    >
      <span className="text-2xl font-black sm:text-3xl">
        {box.opened
          ? box.answeredCorrectly === false
            ? <CloseIcon className="h-8 w-8" strokeWidth={3} />
            : <CheckIcon className="h-8 w-8" strokeWidth={3} />
          : box.boxNumber}
      </span>
      {box.opened ? (
        <span className="text-xs font-bold uppercase tracking-wider">
          {box.answeredCorrectly === undefined
            ? t.boards.openBoxOpenedTag
            : box.answeredCorrectly
              ? t.boards.openBoxRightTag
              : t.boards.openBoxWrongTag}
        </span>
      ) : (
        <span className="text-xs font-bold uppercase tracking-wider opacity-80">
          {t.boards.openBoxOpenTag}
        </span>
      )}
      {box.opened && bonusLabel && (
        <span className="inline-flex items-center gap-1 rounded bg-amber-600/20 px-1.5 py-0.5 text-xs font-extrabold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
          <GiftBoxIcon className="h-3 w-3 shrink-0" />
          <span>{bonusLabel}</span>
        </span>
      )}
    </button>
  );
}

export function OpenTheBoxBoard({
  board,
  teams,
  phase,
  onSelectBox,
}: OpenTheBoxBoardProps) {
  const { t, formatNumber } = useLocale();
  const isFinished = phase === "FINISHED";
  const blocked = isFinished;
  const openedCount = board.boxes.filter((box) => box.opened).length;
  const totalBoxes = board.boxes.length;
  const activeTeamIndex =
    teams.length > 0 ? board.currentTeamIndex % teams.length : -1;
  const activeTeam = activeTeamIndex >= 0 ? teams[activeTeamIndex] : null;

  const columnsClass =
    totalBoxes <= 6
      ? "grid-cols-3 sm:grid-cols-4"
      : totalBoxes <= 12
        ? "grid-cols-4 sm:grid-cols-5"
        : "grid-cols-4 sm:grid-cols-5 lg:grid-cols-5";

  const turnLabel =
    activeTeam && !isFinished
      ? teams.length > 1
        ? formatMessage(t.boards.openBoxTeamPicks, {
            team: activeTeam.name,
          })
        : formatMessage(t.boards.openBoxClassMode, {
            team: activeTeam.name,
          })
      : undefined;

  return (
    <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage flex-1 flex-col gap-3 min-h-0">
      <GameStatusBar
        icon={<GiftBoxIcon className="h-5 w-5" />}
        label={t.boards.openBoxOpenedLabel}
        value={`${openedCount}/${totalBoxes}`}
        turnLabel={turnLabel}
        turnColor={activeTeam?.color}
      />

      {teams.length > 1 && (
        <GameScoreBoard
          variant="chips"
          teams={teams.map((team, idx) => ({
            id: team.id,
            name: team.name,
            color: team.color,
            isActive: idx === activeTeamIndex && !isFinished,
            scoreText: `${team.correctCount} ${
              team.correctCount === 1
                ? t.boards.openBoxHitSingular
                : t.boards.openBoxHitPlural
            } · ${formatNumber(team.score)} ${t.common.pts}`,
          }))}
        />
      )}

      <GameBoardGrid columnsClass={columnsClass}>
        {board.boxes.map((box) => (
          <BoxTile
            key={box.boxNumber}
            box={box}
            disabled={blocked}
            onSelect={() => onSelectBox(box.boxNumber)}
          />
        ))}
      </GameBoardGrid>

      {isFinished && (
        <GameFeedbackBanner
          tone="success"
          icon={<TrophySparkIcon className="h-5 w-5 shrink-0" />}
          title={t.boards.openBoxAllOpened}
        />
      )}
    </div>
  );
}

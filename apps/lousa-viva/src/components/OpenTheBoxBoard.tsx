"use client";

import type { OpenBoxEntry, OpenBoxBoardState } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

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
        {box.opened ? (box.answeredCorrectly === false ? "✕" : "✓") : box.boxNumber}
      </span>
      {box.opened ? (
        <span className="text-[10px] font-bold uppercase tracking-wider">
          {box.answeredCorrectly === undefined
            ? t.boards.openBoxOpenedTag
            : box.answeredCorrectly
              ? t.boards.openBoxRightTag
              : t.boards.openBoxWrongTag}
        </span>
      ) : (
        <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
          {t.boards.openBoxOpenTag}
        </span>
      )}
      {box.opened && bonusLabel && (
        <span className="rounded bg-amber-600/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
          🎁 {bonusLabel}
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
  const activeTeam =
    teams.length > 0
      ? teams[board.currentTeamIndex % teams.length]
      : null;

  const gridClass =
    totalBoxes <= 6
      ? "grid-cols-3 sm:grid-cols-4"
      : totalBoxes <= 12
        ? "grid-cols-4 sm:grid-cols-5"
        : "grid-cols-4 sm:grid-cols-5 lg:grid-cols-5";

  return (
    <div className="flex w-full flex-1 flex-col gap-3 min-h-0">
      {/* Status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/90 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/90">
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {t.boards.openBoxOpenedLabel}{" "}
          <span className="font-mono font-extrabold text-teal-700 dark:text-teal-300">
            {openedCount}/{totalBoxes}
          </span>
        </span>
        {activeTeam && !isFinished && (
          <span
            className="rounded-lg px-3 py-1 text-xs font-bold text-white shadow-sm"
            style={{ backgroundColor: activeTeam.color }}
          >
            {teams.length > 1
              ? formatMessage(t.boards.openBoxTeamPicks, {
                  team: activeTeam.name,
                })
              : formatMessage(t.boards.openBoxClassMode, {
                  team: activeTeam.name,
                })}
          </span>
        )}
      </div>

      {/* Team scores */}
      {teams.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {teams.map((team, idx) => (
            <div
              key={team.id}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-white ${
                idx === board.currentTeamIndex % teams.length && !isFinished
                  ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-950"
                  : "opacity-85"
              }`}
              style={{ backgroundColor: team.color }}
            >
              <span>{team.name}</span>
              <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono">
                {team.correctCount}{" "}
                {team.correctCount === 1
                  ? t.boards.openBoxHitSingular
                  : t.boards.openBoxHitPlural}{" "}
                · {formatNumber(team.score)} {t.common.pts}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Box grid */}
      <div className={`grid flex-1 auto-rows-fr gap-2 sm:gap-3 ${gridClass}`}>
        {board.boxes.map((box) => (
          <BoxTile
            key={box.boxNumber}
            box={box}
            disabled={blocked}
            onSelect={() => onSelectBox(box.boxNumber)}
          />
        ))}
      </div>

      {isFinished && (
        <div className="mt-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-center dark:border-emerald-800 dark:bg-emerald-950/50">
          <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
            {t.boards.openBoxAllOpened}
          </p>
        </div>
      )}
    </div>
  );
}

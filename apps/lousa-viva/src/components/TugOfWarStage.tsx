"use client";

import type { GameQuestion, OptionId } from "@lousa-viva/contracts";
import type { TeamState, TugOfWarState } from "@/lib/game-engine";
import { OPTION_PALETTE } from "@/lib/option-palette";
import { OptionShapeIcon } from "./OptionShapeIcon";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface TugOfWarStageProps {
  leftTeam: TeamState;
  rightTeam: TeamState;
  tugOfWar: TugOfWarState;
  isRevealed: boolean;
  theme: "light" | "dark";
}

function TeamPullerSvg({
  color,
  facing,
  motionClass,
}: {
  color: string;
  facing: "left" | "right";
  motionClass: string;
}) {
  const flip = facing === "right" ? "scale(-1, 1)" : undefined;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 56"
      className={`arena-motion h-10 w-12 sm:h-12 sm:w-14 shrink-0 ${motionClass}`}
    >
      <g transform={flip} style={{ transformOrigin: "32px 28px" }}>
        {/* Back leg braced */}
        <path
          d="M22 36 L12 52"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Front leg */}
        <path
          d="M32 36 L40 52"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Torso leaning back away from center */}
        <path
          d="M22 38 L29 19"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
        />
        {/* Head */}
        <circle cx="26" cy="11" r="6.5" fill={color} />
        {/* Arms pulling the rope */}
        <path
          d="M28 24 L47 26"
          stroke={color}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M31 28 L52 27"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function TugOfWarStage({
  leftTeam,
  rightTeam,
  tugOfWar,
  isRevealed,
  theme,
}: TugOfWarStageProps) {
  const { t } = useLocale();
  const target = Math.max(1, tugOfWar.targetPulls);
  const clampedRatio = Math.max(-1, Math.min(1, tugOfWar.position / target));
  const translatePercent = clampedRatio * 32;

  const leftLocked =
    !isRevealed && tugOfWar.lockedTeamIds.includes(leftTeam.id);
  const rightLocked =
    !isRevealed && tugOfWar.lockedTeamIds.includes(rightTeam.id);
  const leftWonRound = isRevealed && tugOfWar.lastWinnerTeamId === leftTeam.id;
  const rightWonRound =
    isRevealed && tugOfWar.lastWinnerTeamId === rightTeam.id;
  const knockout = Math.abs(tugOfWar.position) >= target;

  const leftMotion = leftWonRound
    ? "tug-pull-left"
    : rightWonRound
      ? "tug-stumble"
      : "";
  const rightMotion = rightWonRound
    ? "tug-pull-right"
    : leftWonRound
      ? "tug-stumble"
      : "";

  const absPos = Math.abs(tugOfWar.position);
  const advantageLabel =
    tugOfWar.position === 0
      ? t.boards.tugRopeCenter
      : tugOfWar.position < 0
        ? `${leftTeam.name} +${absPos}/${target}`
        : `${rightTeam.name} +${absPos}/${target}`;

  return (
    <section
      aria-label={t.boards.tugStageLabel}
      style={{
        backgroundColor: "var(--arena-surface)",
        borderColor: "var(--arena-border)",
      }}
      className="relative shrink-0 overflow-hidden rounded-2xl border p-3 sm:p-4 shadow-sm"
    >
      {/* Team header scoreboard strip */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            style={{ backgroundColor: leftTeam.color }}
            className="h-3.5 w-3.5 shrink-0 rounded-full"
          />
          <span className="truncate text-sm sm:text-base font-extrabold">
            {leftTeam.name}
          </span>
          <span className="rounded-md bg-slate-900/10 px-2 py-0.5 font-mono text-xs font-black dark:bg-white/10">
            {leftTeam.correctCount}{" "}
            {leftTeam.correctCount === 1
              ? t.boards.tugPullSingular
              : t.boards.tugPullPlural}
          </span>
          {leftLocked && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900 dark:bg-red-950 dark:text-red-200">
              {t.boards.tugLocked}
            </span>
          )}
          {leftWonRound && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              {t.boards.tugPulled}
            </span>
          )}
        </div>

        <span
          className={`rounded-full px-3 py-0.5 font-mono text-xs font-extrabold ${
            knockout
              ? "bg-amber-400 text-slate-950"
              : theme === "dark"
                ? "bg-slate-800 text-slate-100"
                : "bg-slate-100 text-slate-900"
          }`}
        >
          {knockout
            ? formatMessage(t.boards.tugKnockout, { advantage: advantageLabel })
            : formatMessage(t.boards.tugMetaAdvantage, {
                target,
                advantage: advantageLabel,
              })}
        </span>

        <div className="flex items-center gap-2 min-w-0">
          {rightLocked && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-900 dark:bg-red-950 dark:text-red-200">
              {t.boards.tugLocked}
            </span>
          )}
          {rightWonRound && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
              {t.boards.tugPulled}
            </span>
          )}
          <span className="rounded-md bg-slate-900/10 px-2 py-0.5 font-mono text-xs font-black dark:bg-white/10">
            {rightTeam.correctCount}{" "}
            {rightTeam.correctCount === 1
              ? t.boards.tugPullSingular
              : t.boards.tugPullPlural}
          </span>
          <span className="truncate text-sm sm:text-base font-extrabold">
            {rightTeam.name}
          </span>
          <span
            aria-hidden="true"
            style={{ backgroundColor: rightTeam.color }}
            className="h-3.5 w-3.5 shrink-0 rounded-full"
          />
        </div>
      </div>

      {/* Arena field + animated rope */}
      <div className="relative h-16 sm:h-20 w-full overflow-hidden rounded-xl border border-slate-300/60 dark:border-slate-700/70">
        {/* Left & Right team territories */}
        <div className="absolute inset-0 grid grid-cols-2">
          <div
            style={{ backgroundColor: leftTeam.color, opacity: 0.14 }}
            className="h-full w-full"
          />
          <div
            style={{ backgroundColor: rightTeam.color, opacity: 0.14 }}
            className="h-full w-full"
          />
        </div>

        {/* Center dividing line */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 border-l-2 border-dashed border-slate-500/80 dark:border-slate-300/70"
        />

        {/* Step ticks along the track */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[18%] bottom-1.5 flex items-center justify-between"
        >
          {Array.from({ length: target * 2 + 1 }, (_, i) => i - target).map(
            (step) => (
              <span
                key={step}
                className={`h-2 w-0.5 rounded-full ${
                  step === 0
                    ? "h-3 w-1 bg-slate-700 dark:bg-slate-200"
                    : step === tugOfWar.position
                      ? "h-3 w-1 bg-amber-500"
                      : "bg-slate-400/60 dark:bg-slate-500/60"
                }`}
              />
            ),
          )}
        </div>

        {/* Moving rope + pullers */}
        <div
          style={{ transform: `translateX(${translatePercent}%)` }}
          className="arena-motion relative z-10 flex h-full w-full items-center justify-center px-4 transition-transform duration-500 ease-out"
        >
          <div className="flex w-3/4 max-w-xl items-center justify-center">
            <TeamPullerSvg
              color={leftTeam.color}
              facing="left"
              motionClass={leftMotion}
            />

            {/* Rope + central knot flag */}
            <div className="relative mx-[-8px] flex flex-1 items-center">
              <div className="h-2.5 w-full rounded-full border border-amber-900/50 bg-gradient-to-b from-amber-300 to-amber-600 shadow-xs" />
              <div
                aria-label={t.boards.tugCenterKnotAria}
                className="absolute left-1/2 top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-rose-600 text-[10px] font-black text-white shadow-md"
              >
                ●
              </div>
            </div>

            <TeamPullerSvg
              color={rightTeam.color}
              facing="right"
              motionClass={rightMotion}
            />
          </div>
        </div>
      </div>

      {/* Round outcome feedback bar */}
      {isRevealed && (
        <div
          className={`mt-2 rounded-lg px-3 py-1.5 text-center text-xs sm:text-sm font-extrabold ${
            tugOfWar.lastOutcome === "pull"
              ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-950/80 dark:text-emerald-200"
              : "bg-amber-100 text-amber-950 dark:bg-amber-950/80 dark:text-amber-200"
          }`}
        >
          {tugOfWar.lastOutcome === "pull"
            ? `${formatMessage(t.boards.tugPullFeedback, {
                team:
                  tugOfWar.lastWinnerTeamId === leftTeam.id
                    ? leftTeam.name
                    : rightTeam.name,
              })}${knockout ? t.boards.tugKnockoutSuffix : ""}`
            : tugOfWar.lastOutcome === "timeout"
              ? t.boards.tugTimeoutFeedback
              : t.boards.tugBothWrongFeedback}
        </div>
      )}
    </section>
  );
}

interface TugOfWarDualPanelsProps {
  leftTeam: TeamState;
  rightTeam: TeamState;
  question: GameQuestion;
  selections: Record<string, OptionId>;
  eliminatedOptionIds: OptionId[];
  tugOfWar: TugOfWarState;
  isRevealed: boolean;
  theme: "light" | "dark";
  onAnswer: (teamId: string, optionId: OptionId) => void;
}

export function TugOfWarDualPanels({
  leftTeam,
  rightTeam,
  question,
  selections,
  eliminatedOptionIds,
  tugOfWar,
  isRevealed,
  theme,
  onAnswer,
}: TugOfWarDualPanelsProps) {
  const { t } = useLocale();
  const teams: Array<{ team: TeamState; sideLabel: string; keysHint: string }> =
    [
      { team: leftTeam, sideLabel: t.boards.tugLeftSide, keysHint: "1–4" },
      { team: rightTeam, sideLabel: t.boards.tugRightSide, keysHint: "7–0" },
    ];

  return (
    <section
      aria-label={t.boards.tugDualPanelsAria}
      className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:flex-1 min-h-0"
    >
      {teams.map(({ team, sideLabel, keysHint }) => {
        const isLocked = tugOfWar.lockedTeamIds.includes(team.id);
        const pickedOption = selections[team.id];
        const isWinner =
          isRevealed && tugOfWar.lastWinnerTeamId === team.id;

        return (
          <div
            key={team.id}
            style={{
              backgroundColor: "var(--arena-surface)",
              borderColor: isWinner ? "#10B981" : team.color,
            }}
            className={`flex flex-col rounded-2xl border-2 p-2.5 sm:p-3 shadow-sm min-h-0 transition-opacity ${
              !isRevealed && isLocked ? "opacity-75" : ""
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: team.color }}
                  className="h-3.5 w-3.5 shrink-0 rounded-full"
                />
                <span className="truncate text-sm sm:text-base font-extrabold">
                  {team.name}
                </span>
                <span className="hidden sm:inline text-xs font-medium opacity-70">
                  ({sideLabel})
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="pointer-fine-only rounded border border-slate-400/40 px-1.5 py-0.5 font-mono text-[11px] font-bold opacity-80">
                  {keysHint}
                </span>
                {!isRevealed && isLocked ? (
                  <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                    {t.boards.tugWrongWait}
                  </span>
                ) : isWinner ? (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                    {t.boards.tugHitFirst}
                  </span>
                ) : (
                  <span
                    style={{
                      backgroundColor: team.color,
                      color: "#FFFFFF",
                    }}
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  >
                    {t.boards.tugTapToPull}
                  </span>
                )}
              </div>
            </div>

            <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 gap-2 min-h-0">
              {question.options.map((option) => {
                const spec = OPTION_PALETTE[option.id];
                const usesDarkOptionText = spec.text === "#0F172A";
                const isEliminated = eliminatedOptionIds.includes(option.id);
                const isCorrect = option.id === question.correctOptionId;
                const isTeamPick = pickedOption === option.id;

                return (
                  <button
                    key={`${team.id}-${option.id}`}
                    type="button"
                    disabled={isRevealed || isLocked || isEliminated}
                    aria-label={formatMessage(t.boards.tugOptionAria, {
                      team: team.name,
                      id: option.id,
                      text: option.text,
                    })}
                    onClick={() => onAnswer(team.id, option.id)}
                    style={{
                      backgroundColor: spec.bg,
                      borderColor:
                        isRevealed && isCorrect
                          ? usesDarkOptionText
                            ? "#0F172A"
                            : "#FACC15"
                          : spec.border,
                      color: spec.text,
                    }}
                    className={`arena-motion arena-option-btn select-none flex items-center justify-between gap-2.5 rounded-xl border-4 px-3 py-2.5 text-left shadow-sm transition ${
                      isEliminated ? "opacity-25 line-through" : ""
                    } ${
                      isRevealed && !isCorrect ? "opacity-40" : ""
                    } ${
                      !isRevealed && isLocked ? "opacity-50 grayscale-[35%]" : ""
                    } ${
                      isRevealed && isCorrect
                        ? usesDarkOptionText
                          ? theme === "dark"
                            ? "ring-4 ring-white shadow-lg"
                            : "ring-4 ring-slate-950 shadow-lg"
                          : "ring-4 ring-yellow-300 shadow-lg"
                        : ""
                    } ${
                      isTeamPick && !isCorrect
                        ? "ring-4 ring-red-600"
                        : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          usesDarkOptionText
                            ? "bg-slate-950/15"
                            : "bg-black/25"
                        }`}
                      >
                        <OptionShapeIcon
                          shape={spec.shape}
                          className="h-5 w-5"
                        />
                      </span>
                      <span className="text-lg font-black shrink-0">
                        {option.id}
                      </span>
                      <span className="line-clamp-2 text-sm sm:text-base font-bold">
                        {option.text}
                      </span>
                    </div>

                    {isTeamPick && (
                      <span className="shrink-0 rounded bg-slate-950/80 px-2 py-0.5 text-[10px] font-black text-white">
                        {isCorrect ? "✓" : "✕"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}

"use client";

import { useId } from "react";
import type { GameQuestion, OptionId } from "@lousa-viva/contracts";
import type { TeamState, TugOfWarState } from "@/lib/game-engine";
import { ARENA_THEME_TOKENS, OPTION_PALETTE } from "@/lib/option-palette";
import { OptionShapeIcon } from "./OptionShapeIcon";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import {
  FEEDBACK_CHIP_CLASSES,
  GameBoardGrid,
  GameFeedbackBanner,
  GameScoreBoard,
  getContrastBadgeTextClass,
} from "@/components/game";
import { CheckIcon, CloseIcon } from "@/components/ui";

interface TugOfWarStageProps {
  leftTeam: TeamState;
  rightTeam: TeamState;
  tugOfWar: TugOfWarState;
  isRevealed: boolean;
  theme: "light" | "dark";
}

function getTeamInitial(name: string, fallback: string): string {
  const first = name.trim().charAt(0);
  return first ? first.toUpperCase() : fallback;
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
      viewBox="0 0 88 76"
      className={`arena-motion aspect-[88/76] h-[clamp(3rem,10dvh,6rem)] w-auto shrink-0 ${motionClass}`}
    >
      <g transform={flip} style={{ transformOrigin: "44px 38px" }}>
        {/* Ground shadow */}
        <ellipse
          cx="40"
          cy="68"
          rx="24"
          ry="4.5"
          fill="currentColor"
          opacity="0.16"
        />

        {/* Back leg braced firmly */}
        <path
          d="M32 45 L17 64 L11 64"
          fill="none"
          stroke={color}
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Front leg planted forward */}
        <path
          d="M44 45 L55 57 L61 65"
          fill="none"
          stroke={color}
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Athletic sneakers */}
        <ellipse cx="14" cy="65" rx="6.5" ry="3.2" fill={color} />
        <ellipse cx="63" cy="65" rx="6.5" ry="3.2" fill={color} />

        {/* Leaning athletic torso / jersey */}
        <path
          d="M27 46 C26 34 31 24 41 22 L49 26 C46 36 45 43 44 47 Z"
          fill={color}
          stroke="var(--arena-surface)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Jersey stripe */}
        <path
          d="M34 29 L43 32"
          stroke="var(--arena-surface)"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.65"
        />

        {/* Head with sporty headband */}
        <circle
          cx="37"
          cy="14"
          r="9"
          fill={color}
          stroke="var(--arena-surface)"
          strokeWidth="1.5"
        />
        <path
          d="M29 12.5 Q37 9.5 45 12.5"
          fill="none"
          stroke="var(--arena-surface)"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Back arm reaching forward */}
        <path
          d="M38 28 L57 32 L72 34"
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Front arm gripping rope */}
        <path
          d="M44 31 L62 35 L78 35"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Clenched hands gripping rope */}
        <circle
          cx="72"
          cy="34"
          r="3.8"
          fill={color}
          stroke="var(--arena-surface)"
          strokeWidth="1.3"
        />
        <circle
          cx="79"
          cy="35"
          r="4"
          fill={color}
          stroke="var(--arena-surface)"
          strokeWidth="1.3"
        />
      </g>
    </svg>
  );
}

function RopeSegmentSvg({ side }: { side: "left" | "right" }) {
  const uid = useId();
  const patternId = `tug-rope-weave-${side}-${uid.replace(/:/g, "")}`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 20"
      preserveAspectRatio="none"
      className="h-4 w-full sm:h-5 text-amber-600 dark:text-amber-400"
    >
      <defs>
        <pattern
          id={patternId}
          width="16"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <rect
            x="0"
            y="4"
            width="16"
            height="12"
            fill="currentColor"
            opacity="0.9"
          />
          <path
            d="M0 16 L8 4 M8 16 L16 4"
            stroke="var(--arena-surface)"
            strokeWidth="2.4"
            opacity="0.55"
          />
          <path
            d="M-4 16 L4 4 M12 16 L20 4"
            stroke="var(--arena-text)"
            strokeWidth="1.4"
            opacity="0.22"
          />
        </pattern>
      </defs>
      <rect
        x="0"
        y="4"
        width="220"
        height="12"
        rx="6"
        fill={`url(#${patternId})`}
        stroke="var(--arena-border)"
        strokeWidth="1.2"
      />
      {/* Grip tape near the puller hands */}
      <rect
        x={side === "left" ? 6 : 196}
        y="3"
        width="18"
        height="14"
        rx="3"
        fill="var(--arena-text)"
        opacity="0.25"
      />
    </svg>
  );
}

function CenterKnotFlag({
  ariaLabel,
  leadColor,
  direction,
}: {
  ariaLabel: string;
  leadColor: string | null;
  direction: "left" | "right" | "center";
}) {
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="relative z-10 -mx-2 flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        className="h-full w-full drop-shadow-sm"
      >
        {/* Outer badge ring */}
        <circle
          cx="24"
          cy="24"
          r="20"
          fill="var(--arena-surface)"
          stroke={leadColor ?? "var(--arena-border)"}
          strokeWidth="3.5"
        />
        {/* Diamond flag emblem */}
        <path
          d="M24 9 L37 24 L24 39 L11 24 Z"
          className="fill-rose-600 dark:fill-rose-500"
          stroke="var(--arena-surface)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {direction === "left" && (
          <path
            d="M27 18 L20 24 L27 30"
            fill="none"
            stroke="var(--arena-surface)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {direction === "right" && (
          <path
            d="M21 18 L28 24 L21 30"
            fill="none"
            stroke="var(--arena-surface)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {direction === "center" && (
          <path
            d="M24 17 L24 31"
            fill="none"
            stroke="var(--arena-surface)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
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
  const translatePercent = clampedRatio * 30;

  const leftLocked =
    !isRevealed && tugOfWar.lockedTeamIds.includes(leftTeam.id);
  const rightLocked =
    !isRevealed && tugOfWar.lockedTeamIds.includes(rightTeam.id);
  const leftWonRound = isRevealed && tugOfWar.lastWinnerTeamId === leftTeam.id;
  const rightWonRound =
    isRevealed && tugOfWar.lastWinnerTeamId === rightTeam.id;
  const knockout = Math.abs(tugOfWar.position) >= target;
  const leftChampion = knockout && tugOfWar.position < 0;
  const rightChampion = knockout && tugOfWar.position > 0;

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

  const leftRemaining = Math.max(0, target + tugOfWar.position);
  const rightRemaining = Math.max(0, target - tugOfWar.position);
  const leadDirection: "left" | "right" | "center" =
    tugOfWar.position < 0
      ? "left"
      : tugOfWar.position > 0
        ? "right"
        : "center";
  const leadColor =
    tugOfWar.position < 0
      ? leftTeam.color
      : tugOfWar.position > 0
        ? rightTeam.color
        : null;

  const leftSteps = Array.from({ length: target }, (_, i) => i - target);
  const rightSteps = Array.from({ length: target }, (_, i) => i + 1);
  const allSteps = [...leftSteps, 0, ...rightSteps];

  const getTeamStatusChip = (
    champion: boolean,
    locked: boolean,
    wonRound: boolean,
  ) => {
    if (champion) {
      return { label: t.boards.tugChampionBadge, tone: "warning" as const };
    }
    if (locked) {
      return { label: t.boards.tugLocked, tone: "error" as const };
    }
    if (wonRound) {
      return { label: t.boards.tugPulled, tone: "success" as const };
    }
    return null;
  };

  return (
    <section
      aria-label={t.boards.tugStageLabel}
      style={{
        backgroundColor: "var(--arena-surface)",
        borderColor: "var(--arena-border)",
      }}
      className="relative mx-auto w-full max-w-7xl 2xl:max-w-page-stage shrink-0 overflow-hidden rounded-2xl border p-3 sm:p-4 shadow-sm"
    >
      {/* Shared duel scoreboard strip */}
      <GameScoreBoard
        variant="duel"
        className="mb-2.5"
        teams={[
          {
            id: leftTeam.id,
            name: leftTeam.name,
            color: leftTeam.color,
            scoreText: String(leftTeam.correctCount),
            scoreUnit:
              leftTeam.correctCount === 1
                ? t.boards.tugPullSingular
                : t.boards.tugPullPlural,
            isChampion: leftChampion,
            statusChip: getTeamStatusChip(leftChampion, leftLocked, leftWonRound),
          },
          {
            id: rightTeam.id,
            name: rightTeam.name,
            color: rightTeam.color,
            scoreText: String(rightTeam.correctCount),
            scoreUnit:
              rightTeam.correctCount === 1
                ? t.boards.tugPullSingular
                : t.boards.tugPullPlural,
            isChampion: rightChampion,
            statusChip: getTeamStatusChip(
              rightChampion,
              rightLocked,
              rightWonRound,
            ),
          },
        ]}
        duelCenterSlot={
          <span
            className={`inline-flex items-center rounded-full px-3.5 py-1.5 font-mono text-sm sm:text-base font-extrabold shadow-xs ${
              knockout
                ? "bg-amber-400 text-slate-950"
                : theme === "dark"
                  ? "bg-slate-800 text-slate-100 border border-slate-700"
                  : "bg-slate-100 text-slate-900 border border-slate-300"
            }`}
          >
            {knockout
              ? formatMessage(t.boards.tugKnockout, {
                  advantage: advantageLabel,
                })
              : formatMessage(t.boards.tugMetaAdvantage, {
                  target,
                  advantage: advantageLabel,
                })}
          </span>
        }
      />

      {/* Enlarged Arena Dispute Field (>= 20dvh on widescreen lousa) */}
      <div
        style={{ borderColor: "var(--arena-border)" }}
        className={`arena-motion relative flex min-h-[clamp(72px,calc(100dvh-680px),21dvh)] w-full items-center overflow-hidden rounded-xl border ${
          knockout ? "tug-knockout-shake" : ""
        }`}
      >
        {/* Left & Right gradient team territories */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-2"
        >
          <div
            style={{
              background: `linear-gradient(90deg, color-mix(in srgb, ${leftTeam.color} 24%, transparent) 0%, color-mix(in srgb, ${leftTeam.color} 6%, transparent) 100%)`,
            }}
            className="h-full w-full"
          />
          <div
            style={{
              background: `linear-gradient(270deg, color-mix(in srgb, ${rightTeam.color} 24%, transparent) 0%, color-mix(in srgb, ${rightTeam.color} 6%, transparent) 100%)`,
            }}
            className="h-full w-full"
          />
        </div>

        {/* Knockout end-zone markers */}
        <div
          aria-hidden="true"
          style={{
            borderColor: leftTeam.color,
            backgroundColor: `color-mix(in srgb, ${leftTeam.color} 16%, transparent)`,
          }}
          className="pointer-events-none absolute inset-y-0 left-0 w-3 sm:w-4 border-r-2 border-dashed opacity-80"
        />
        <div
          aria-hidden="true"
          style={{
            borderColor: rightTeam.color,
            backgroundColor: `color-mix(in srgb, ${rightTeam.color} 16%, transparent)`,
          }}
          className="pointer-events-none absolute inset-y-0 right-0 w-3 sm:w-4 border-l-2 border-dashed opacity-80"
        />

        {/* Subtle ground track horizon */}
        <div
          aria-hidden="true"
          style={{
            borderColor: "var(--arena-border)",
            backgroundColor: "var(--arena-bg)",
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 border-t opacity-65"
        />

        {/* Reinforced center dividing line & neutral zone ring */}
        <div
          aria-hidden="true"
          style={{ borderColor: "var(--arena-border)" }}
          className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dashed"
        />
        <div
          aria-hidden="true"
          style={{ borderColor: "var(--arena-border)" }}
          className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed opacity-40"
        />

        {/* Moving braided rope + center SVG knot + expressive pullers */}
        <div
          style={{ transform: `translateX(${translatePercent}%)` }}
          className="arena-motion relative z-10 flex h-full w-full items-center justify-center px-4 transition-transform duration-500 ease-out"
        >
          <div className="flex w-4/5 max-w-2xl items-center justify-center">
            <TeamPullerSvg
              color={leftTeam.color}
              facing="left"
              motionClass={leftMotion}
            />

            <div className="relative -mx-3 flex flex-1 items-center">
              <div className="flex-1">
                <RopeSegmentSvg side="left" />
              </div>
              <CenterKnotFlag
                ariaLabel={t.boards.tugCenterKnotAria}
                leadColor={leadColor}
                direction={leadDirection}
              />
              <div className="flex-1">
                <RopeSegmentSvg side="right" />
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

      {/* Segmented Momentum Bar (position, targetPulls & remaining distance in 500ms) */}
      <div
        role="region"
        aria-label={t.boards.tugMomentumAria}
        style={{
          borderColor: "var(--arena-border)",
          backgroundColor: "var(--arena-bg)",
        }}
        className="mt-2.5 flex flex-col gap-1.5 rounded-xl border px-3 py-2 sm:flex-row sm:items-center sm:gap-3"
      >
        <div className="flex items-center justify-between gap-2 sm:w-auto">
          <span
            style={{ color: "var(--arena-text)" }}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold tabular-nums"
          >
            <span
              aria-hidden="true"
              style={{ backgroundColor: leftTeam.color }}
              className="h-2.5 w-2.5 rounded-full shrink-0"
            />
            {leftRemaining === 0
              ? t.boards.tugKnockoutZoneLabel
              : formatMessage(t.boards.tugRemainingToKnockout, {
                  count: leftRemaining,
                })}
          </span>
          <span
            style={{ color: "var(--arena-text)" }}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold tabular-nums sm:hidden"
          >
            {rightRemaining === 0
              ? t.boards.tugKnockoutZoneLabel
              : formatMessage(t.boards.tugRemainingToKnockout, {
                  count: rightRemaining,
                })}
            <span
              aria-hidden="true"
              style={{ backgroundColor: rightTeam.color }}
              className="h-2.5 w-2.5 rounded-full shrink-0"
            />
          </span>
        </div>

        {/* Ruler track */}
        <div className="relative flex flex-1 items-center">
          <div
            style={{
              backgroundColor: "var(--arena-surface)",
              borderColor: "var(--arena-border)",
            }}
            className="relative h-5 w-full overflow-hidden rounded-full border"
          >
            {/* Left directional momentum fill (transform: scaleX only) */}
            <div
              aria-hidden="true"
              style={{
                backgroundColor: leftTeam.color,
                transform: `scaleX(${tugOfWar.position < 0 ? Math.abs(clampedRatio) : 0})`,
              }}
              className="arena-motion absolute inset-y-0 right-1/2 w-1/2 origin-right opacity-80 transition-transform duration-500 ease-out"
            />
            {/* Right directional momentum fill (transform: scaleX only) */}
            <div
              aria-hidden="true"
              style={{
                backgroundColor: rightTeam.color,
                transform: `scaleX(${tugOfWar.position > 0 ? Math.abs(clampedRatio) : 0})`,
              }}
              className="arena-motion absolute inset-y-0 left-1/2 w-1/2 origin-left opacity-80 transition-transform duration-500 ease-out"
            />

            {/* Segmented step dividers */}
            <div
              aria-hidden="true"
              className="pointer-events-none relative z-10 flex h-full w-full items-stretch justify-between px-1"
            >
              {allSteps.map((step) => (
                <span
                  key={step}
                  style={{
                    backgroundColor:
                      step === 0 ? "var(--arena-text)" : "var(--arena-border)",
                  }}
                  className={
                    step === 0
                      ? "h-full w-1 opacity-70"
                      : "my-auto h-2.5 w-0.5 rounded-full opacity-75"
                  }
                />
              ))}
            </div>
          </div>

          {/* Sliding position pin (transform: translateX only, 500ms ease-out) */}
          <div
            aria-hidden="true"
            style={{ transform: `translateX(${clampedRatio * 50}%)` }}
            className="arena-motion pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-transform duration-500 ease-out"
          >
            <span
              style={{
                backgroundColor: leadColor ?? "var(--arena-text)",
                borderColor: "var(--arena-surface)",
              }}
              className="h-6 w-3 rounded-full border-2 shadow-sm"
            />
          </div>
        </div>

        <span
          style={{ color: "var(--arena-text)" }}
          className="hidden sm:inline-flex items-center gap-1.5 text-sm font-extrabold tabular-nums shrink-0"
        >
          {rightRemaining === 0
            ? t.boards.tugKnockoutZoneLabel
            : formatMessage(t.boards.tugRemainingToKnockout, {
                count: rightRemaining,
              })}
          <span
            aria-hidden="true"
            style={{ backgroundColor: rightTeam.color }}
            className="h-2.5 w-2.5 rounded-full shrink-0"
          />
        </span>
      </div>

      {/* Shared semantic round outcome feedback banner */}
      {isRevealed && (
        <GameFeedbackBanner
          tone={tugOfWar.lastOutcome === "pull" ? "success" : "warning"}
          ariaLabel={t.boards.tugRoundBannerAria}
          accentColor={
            tugOfWar.lastOutcome === "pull"
              ? tugOfWar.lastWinnerTeamId === leftTeam.id
                ? leftTeam.color
                : rightTeam.color
              : undefined
          }
          className="tug-banner-enter mt-2.5"
          title={
            tugOfWar.lastOutcome === "pull"
              ? `${formatMessage(t.boards.tugPullFeedback, {
                  team:
                    tugOfWar.lastWinnerTeamId === leftTeam.id
                      ? leftTeam.name
                      : rightTeam.name,
                })}${knockout ? t.boards.tugKnockoutSuffix : ""}`
              : tugOfWar.lastOutcome === "timeout"
                ? t.boards.tugTimeoutFeedback
                : t.boards.tugBothWrongFeedback
          }
        />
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
  const teams: Array<{
    team: TeamState;
    sideLabel: string;
    keysHint: string;
    fallbackInitial: string;
  }> = [
    {
      team: leftTeam,
      sideLabel: t.boards.tugLeftSide,
      keysHint: "1–4",
      fallbackInitial: "1",
    },
    {
      team: rightTeam,
      sideLabel: t.boards.tugRightSide,
      keysHint: "7–0",
      fallbackInitial: "2",
    },
  ];

  return (
    <section
      aria-label={t.boards.tugDualPanelsAria}
      className="mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage lg:flex-1 lg:shrink-0"
    >
      <GameBoardGrid
        maxWidth="full"
        columnsClass="grid-cols-1 md:grid-cols-2"
      >
        {teams.map(({ team, sideLabel, keysHint, fallbackInitial }) => {
          const isLocked = tugOfWar.lockedTeamIds.includes(team.id);
          const pickedOption = selections[team.id];
          const isWinner = isRevealed && tugOfWar.lastWinnerTeamId === team.id;

          return (
            <div
              key={team.id}
              style={{
                backgroundColor: "var(--arena-surface)",
                borderColor: isWinner ? undefined : team.color,
              }}
              className={`arena-motion flex flex-col rounded-2xl border-2 p-2.5 sm:p-3 shadow-sm transition-opacity ${
                isWinner ? "border-emerald-500 ring-2 ring-emerald-400/50" : ""
              } ${!isRevealed && isLocked ? "opacity-75" : ""}`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: team.color }}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black ${getContrastBadgeTextClass(
                      team.color,
                    )}`}
                  >
                    {getTeamInitial(team.name, fallbackInitial)}
                  </span>
                  <span className="truncate text-base sm:text-lg font-extrabold">
                    {team.name}
                  </span>
                  <span
                    style={{ color: "var(--arena-muted)" }}
                    className="hidden sm:inline text-sm font-medium"
                  >
                    ({sideLabel})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    style={{
                      borderColor: "var(--arena-border)",
                      color: "var(--arena-muted)",
                    }}
                    className="pointer-fine-only rounded border px-2 py-0.5 font-mono text-sm font-bold"
                  >
                    {keysHint}
                  </span>
                  {!isRevealed && isLocked ? (
                    <span
                      className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${FEEDBACK_CHIP_CLASSES.error}`}
                    >
                      {t.boards.tugWrongWait}
                    </span>
                  ) : isWinner ? (
                    <span
                      className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${FEEDBACK_CHIP_CLASSES.success}`}
                    >
                      {t.boards.tugHitFirst}
                    </span>
                  ) : (
                    <span
                      style={{ backgroundColor: team.color }}
                      className={`rounded-full px-3 py-0.5 text-sm font-bold ${getContrastBadgeTextClass(
                        team.color,
                      )}`}
                    >
                      {t.boards.tugTapToPull}
                    </span>
                  )}
                </div>
              </div>

              <GameBoardGrid
                maxWidth="full"
                columnsClass="grid-cols-1 sm:grid-cols-2"
              >
                {question.options.map((option) => {
                  const spec = OPTION_PALETTE[option.id];
                  const usesDarkOptionText =
                    spec.text === ARENA_THEME_TOKENS.light.text;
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
                          isRevealed && isCorrect ? undefined : spec.border,
                        color: spec.text,
                      }}
                      className={`arena-motion arena-option-btn select-none flex min-h-[44px] items-center justify-between gap-2.5 rounded-xl border-4 px-3 py-2.5 text-left shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                        isEliminated ? "opacity-25 line-through" : ""
                      } ${isRevealed && !isCorrect ? "opacity-40" : ""} ${
                        !isRevealed && isLocked ? "opacity-50 grayscale-[35%]" : ""
                      } ${
                        isRevealed && isCorrect
                          ? usesDarkOptionText
                            ? theme === "dark"
                              ? "border-white ring-4 ring-white shadow-lg"
                              : "border-slate-950 ring-4 ring-slate-950 shadow-lg"
                            : "border-amber-300 ring-4 ring-amber-300 shadow-lg"
                          : ""
                      } ${
                        isTeamPick && !isCorrect ? "ring-4 ring-red-600" : ""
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
                        {" "}
                        <span className="break-words text-sm sm:text-base font-bold">
                          {option.text}
                        </span>
                      </div>

                      {isTeamPick && (
                        <span className="shrink-0 rounded bg-slate-950/85 px-2 py-0.5 text-sm font-black text-white">
                          {isCorrect ? (
                            <CheckIcon className="h-5 w-5" strokeWidth={3} />
                          ) : (
                            <CloseIcon className="h-5 w-5" strokeWidth={3} />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </GameBoardGrid>
            </div>
          );
        })}
      </GameBoardGrid>
    </section>
  );
}

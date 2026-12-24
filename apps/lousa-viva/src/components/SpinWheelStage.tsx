"use client";

import { ShortcutLabel } from "@/components/ui/ShortcutLabel";
import { useEffect, useMemo, useRef } from "react";
import type {
  EditableDeckQuestion,
  TeamState,
  WheelState,
} from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { GameButton } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";

interface SpinWheelStageProps {
  wheel: WheelState;
  questions: readonly EditableDeckQuestion[];
  teams: TeamState[];
  theme: "light" | "dark";
  onSpinStart: () => void;
  onSpinComplete: () => void;
}

const SLICE_PALETTE: ReadonlyArray<{ bg: string; text: string }> = [
  { bg: "#0369A1", text: "#FFFFFF" }, // Azul Escuro
  { bg: "#C2410C", text: "#FFFFFF" }, // Laranja Escuro
  { bg: "#4D7C0F", text: "#FFFFFF" }, // Oliva Escuro
  { bg: "#BE185D", text: "#FFFFFF" }, // Magenta Escuro
  { bg: "#6D28D9", text: "#FFFFFF" }, // Violeta
  { bg: "#0F766E", text: "#FFFFFF" }, // Teal
  { bg: "#B45309", text: "#FFFFFF" }, // Âmbar Escuro
  { bg: "#1E293B", text: "#FFFFFF" }, // Ardósia
];

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSectorPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArcFlag = endDeg - startDeg <= 180 ? "0" : "1";
  return [
    `M ${cx} ${cy}`,
    `L ${end.x.toFixed(3)} ${end.y.toFixed(3)}`,
    `A ${r} ${r} 0 ${largeArcFlag} 1 ${start.x.toFixed(3)} ${start.y.toFixed(3)}`,
    "Z",
  ].join(" ");
}

function truncateLabel(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function SpinWheelStage({
  wheel,
  questions,
  teams,
  theme,
  onSpinStart,
  onSpinComplete,
}: SpinWheelStageProps) {
  const { t, formatNumber } = useLocale();
  const isDark = theme === "dark";
  const completionFiredRef = useRef(false);
  const completeCbRef = useRef(onSpinComplete);
  completeCbRef.current = onSpinComplete;

  useEffect(() => {
    if (!wheel.spinning) {
      completionFiredRef.current = false;
      return;
    }
    completionFiredRef.current = false;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delayMs = prefersReducedMotion ? 60 : 3300;
    const timer = window.setTimeout(() => {
      if (!completionFiredRef.current) {
        completionFiredRef.current = true;
        completeCbRef.current();
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [wheel.spinning, wheel.rotationDeg]);

  const questionById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const slices = useMemo(
    () =>
      wheel.remainingQuestionIds.map((id, idx) => {
        const q = questionById.get(id);
        return {
          id,
          index: idx,
          shortCode: `Q${idx + 1}`,
          prompt:
            q?.prompt ??
            formatMessage(t.boards.wheelPromptFallback, { num: idx + 1 }),
        };
      }),
    [questionById, t.boards.wheelPromptFallback, wheel.remainingQuestionIds],
  );

  const total = slices.length;
  const isCompactLabels = total > 12;
  const activeTeam =
    teams[wheel.currentTeamIndex % Math.max(1, teams.length)] ?? teams[0];
  const targetSpinsLabel = wheel.removeAfterSpin
    ? formatMessage(t.boards.wheelSlicesLeft, {
        count: wheel.remainingQuestionIds.length,
      })
    : formatMessage(t.boards.wheelSpinOf, {
        current: wheel.spinsCompleted + 1,
        total: wheel.maxSpins ?? wheel.initialQuestionIds.length,
      });

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-4 min-h-0"
      data-testid="spin-wheel-stage"
    >
      {/* Placar compacto das equipes + equipe da vez */}
      <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
        {teams.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2">
            {teams.map((team) => {
              const isTurn = activeTeam?.id === team.id;
              return (
                <div
                  key={team.id}
                  style={{
                    borderColor: isTurn ? team.color : "var(--arena-border)",
                    backgroundColor: isTurn
                      ? team.color
                      : "var(--arena-surface)",
                    color: isTurn ? "#FFFFFF" : "var(--arena-text)",
                  }}
                  className="flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-xs sm:text-sm font-bold shadow-xs"
                >
                  <span>{team.name}</span>
                  <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-xs">
                    {team.score}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              isDark
                ? "bg-indigo-950 text-indigo-200"
                : "bg-indigo-100 text-indigo-900"
            }`}
          >
            {formatMessage(t.boards.wheelWholeClassScore, {
              score: formatNumber(teams[0]?.score ?? 0),
            })}
          </span>
        )}

        <span
          className={`rounded-full px-3.5 py-1 text-xs sm:text-sm font-extrabold ${
            isDark
              ? "bg-slate-800 text-slate-200 border border-slate-700"
              : "bg-white text-slate-800 border border-slate-300"
          }`}
        >
          {teams.length > 1 && activeTeam
            ? formatMessage(t.boards.wheelTurnPrefix, { team: activeTeam.name })
            : ""}
          {targetSpinsLabel}
        </span>
      </div>

      {/* Palco SVG da Roleta */}
      <div className="relative flex flex-col items-center justify-center">
        {/* Ponteiro fixo no topo (12h) */}
        <div
          aria-hidden="true"
          className="z-20 -mb-3 flex flex-col items-center drop-shadow-md"
        >
          <svg width="36" height="28" viewBox="0 0 36 28">
            <polygon
              points="18,27 3,2 33,2"
              fill={isDark ? "#FACC15" : "#0F172A"}
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
          </svg>
        </div>

        <div className="relative w-[300px] h-[300px] sm:w-[370px] sm:h-[370px] lg:w-[420px] lg:h-[420px]">
          <svg
            viewBox="0 0 400 400"
            role="img"
            aria-label={formatMessage(t.boards.wheelSvgAria, {
              total,
              sliceWord:
                total === 1
                  ? t.boards.wheelSliceSingular
                  : t.boards.wheelSlicePlural,
            })}
            style={{
              transform: `rotate(${wheel.rotationDeg}deg)`,
              transition: wheel.spinning
                ? "transform 3.2s cubic-bezier(0.16, 1, 0.3, 1)"
                : "none",
            }}
            className="arena-motion h-full w-full drop-shadow-xl"
          >
            <circle
              cx="200"
              cy="200"
              r="192"
              fill={isDark ? "#0F172A" : "#FFFFFF"}
              stroke={isDark ? "#475569" : "#CBD5E1"}
              strokeWidth="6"
            />

            {total === 1 && slices[0] ? (
              <g>
                <title>{slices[0].prompt}</title>
                <circle
                  cx="200"
                  cy="200"
                  r="184"
                  fill={SLICE_PALETTE[0]!.bg}
                  stroke="#FFFFFF"
                  strokeWidth="3"
                />
                <text
                  x="200"
                  y="112"
                  fill={SLICE_PALETTE[0]!.text}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="16"
                  fontWeight="800"
                >
                  #1 · {truncateLabel(slices[0].prompt, 24)}
                </text>
              </g>
            ) : (
              slices.map((slice, idx) => {
                const sliceAngle = 360 / total;
                const startDeg = idx * sliceAngle;
                const endDeg = (idx + 1) * sliceAngle;
                const midDeg = startDeg + sliceAngle / 2;

                let paletteIdx = idx % SLICE_PALETTE.length;
                if (
                  total > 1 &&
                  idx === total - 1 &&
                  paletteIdx === 0
                ) {
                  paletteIdx = 2;
                }
                const spec = SLICE_PALETTE[paletteIdx]!;

                const labelRadius = total >= 10 ? 132 : 122;
                const labelPos = polarToCartesian(200, 200, labelRadius, midDeg);
                const textRotation =
                  midDeg > 180 ? midDeg + 90 : midDeg - 90;
                const labelText = isCompactLabels
                  ? slice.shortCode
                  : `${slice.index + 1}. ${truncateLabel(
                      slice.prompt,
                      total > 8 ? 11 : 16,
                    )}`;

                return (
                  <g key={slice.id}>
                    <title>{`${slice.shortCode}: ${slice.prompt}`}</title>
                    <path
                      d={describeSectorPath(200, 200, 184, startDeg, endDeg)}
                      fill={spec.bg}
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill={spec.text}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={total > 10 ? "12" : "13"}
                      fontWeight="800"
                      transform={`rotate(${textRotation.toFixed(2)} ${labelPos.x.toFixed(2)} ${labelPos.y.toFixed(2)})`}
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })
            )}
          </svg>

          {/* Botão central Girar (>= 48px) */}
          <button
            type="button"
            disabled={wheel.spinning || total === 0}
            onClick={onSpinStart}
            aria-label={t.boards.wheelSpinAria}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 min-h-[76px] min-w-[76px] sm:min-h-[86px] sm:min-w-[86px] rounded-full border-4 border-white bg-slate-950 text-white font-black text-xs sm:text-sm uppercase tracking-wide shadow-2xl transition hover:scale-105 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center px-2 text-center"
          >
            {wheel.spinning ? t.boards.wheelSpinningShort : t.boards.wheelSpinShort}
          </button>
        </div>
      </div>

      {/* Ação principal e legenda compacta quando > 12 fatias */}
      <div className="flex flex-col items-center gap-2">
        <GameButton
          variant="primary"
          size="lg"
          disabled={wheel.spinning || total === 0}
          onClick={onSpinStart}
          className="px-8 font-extrabold shadow-md"
        >
          {wheel.spinning ? (
            t.boards.wheelSpinningLong
          ) : (
            <ShortcutLabel text={t.boards.wheelSpinLong} />
          )}
        </GameButton>

        {isCompactLabels && (
          <p
            className={`text-xs font-medium text-center max-w-xl ${
              isDark ? "text-slate-400" : "text-slate-600"
            }`}
          >
            {formatMessage(t.boards.wheelHoverTip, { total })}
          </p>
        )}
      </div>
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { ARENA_THEME_TOKENS, getContrastRatio } from "@/lib/option-palette";
import { FEEDBACK_CHIP_CLASSES, type GameFeedbackTone } from "./GameFeedbackBanner";

export interface GameScoreItem {
  id: string;
  name: string;
  color: string;
  /** Primary formatted numeric or summary metric (e.g., "400" or "2 pares · 400 pts"). */
  scoreText: string;
  /** Optional unit label displayed next to large numbers in duel mode. */
  scoreUnit?: string;
  /** Optional selected option tag (e.g., "A"). */
  selectedTag?: string;
  /** Optional active score multiplier (e.g., 2). */
  multiplier?: number;
  /** Highlights this team as currently active/selected. */
  isActive?: boolean;
  /** Marks this team as round/match champion highlight. */
  isChampion?: boolean;
  /** Optional rank index (1-based) for ranking grid mode. */
  rank?: number;
  /** Optional status chip (e.g., locked, pulled, champion). */
  statusChip?: {
    label: string;
    tone: GameFeedbackTone;
  } | null;
}

export interface GameScoreBoardProps {
  /** Teams to render. */
  teams: GameScoreItem[];
  /** Visual layout variant shared across dynamics. */
  variant?: "chips" | "ranking" | "duel";
  /** Optional selection handler enabling interactive team buttons in `chips` mode. */
  onSelectTeam?: (teamId: string) => void;
  /** Accessible landmark label for the scoreboard region. */
  ariaLabel?: string;
  /** Center status pill slot used in `duel` mode. */
  duelCenterSlot?: ReactNode;
  /** Applies special spotlight styling on the active team chip. */
  spotlightActive?: boolean;
  /** Additional container classes. */
  className?: string;
}

export function getContrastBadgeTextClass(hexColor: string): string {
  const clean = hexColor.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return "text-white";
  }
  const darkRatio = getContrastRatio(clean, ARENA_THEME_TOKENS.light.text);
  const lightRatio = getContrastRatio(clean, ARENA_THEME_TOKENS.dark.text);
  return darkRatio > lightRatio ? "text-slate-950" : "text-white";
}

function getInitial(name: string, fallback: string): string {
  const first = name.trim().charAt(0);
  return first ? first.toUpperCase() : fallback;
}

/**
 * Shared team scoreboard and selector component across all game modes.
 */
export function GameScoreBoard({
  teams,
  variant = "chips",
  onSelectTeam,
  ariaLabel,
  duelCenterSlot,
  spotlightActive = false,
  className = "",
}: GameScoreBoardProps) {
  if (variant === "duel" && teams.length >= 2) {
    const left = teams[0]!;
    const right = teams[1]!;

    return (
      <div
        role={ariaLabel ? "region" : undefined}
        aria-label={ariaLabel}
        className={`grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto_1fr] md:items-center ${className}`}
      >
        {/* Left Team */}
        <div
          style={{
            borderColor: left.isChampion ? left.color : "var(--arena-border)",
            backgroundColor: left.isChampion
              ? `color-mix(in srgb, ${left.color} 12%, var(--arena-surface))`
              : "var(--arena-bg)",
          }}
          className={`arena-motion flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2 min-w-0 ${
            left.isChampion ? "tug-champion-burst ring-2 ring-amber-400" : ""
          }`}
        >
          <span
            aria-hidden="true"
            style={{ backgroundColor: left.color }}
            className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full text-base sm:text-lg font-black shadow-xs ${getContrastBadgeTextClass(
              left.color,
            )}`}
          >
            {getInitial(left.name, "1")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base sm:text-lg font-extrabold leading-tight">
              {left.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xl sm:text-2xl font-black tabular-nums leading-none">
                {left.scoreText}
              </span>
              {left.scoreUnit && (
                <span
                  style={{ color: "var(--arena-muted)" }}
                  className="text-sm font-bold"
                >
                  {left.scoreUnit}
                </span>
              )}
            </div>
          </div>
          {left.statusChip && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold ${
                left.isChampion
                  ? "bg-amber-400 text-slate-950 font-black"
                  : FEEDBACK_CHIP_CLASSES[left.statusChip.tone]
              }`}
            >
              {left.statusChip.label}
            </span>
          )}
        </div>

        {/* Center Duel Slot */}
        <div className="flex justify-center">{duelCenterSlot}</div>

        {/* Right Team */}
        <div
          style={{
            borderColor: right.isChampion ? right.color : "var(--arena-border)",
            backgroundColor: right.isChampion
              ? `color-mix(in srgb, ${right.color} 12%, var(--arena-surface))`
              : "var(--arena-bg)",
          }}
          className={`arena-motion flex flex-wrap items-center justify-end gap-2.5 rounded-xl border px-3 py-2 min-w-0 ${
            right.isChampion ? "tug-champion-burst ring-2 ring-amber-400" : ""
          }`}
        >
          {right.statusChip && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold ${
                right.isChampion
                  ? "bg-amber-400 text-slate-950 font-black"
                  : FEEDBACK_CHIP_CLASSES[right.statusChip.tone]
              }`}
            >
              {right.statusChip.label}
            </span>
          )}
          <div className="min-w-0 flex-1 text-right">
            <p className="truncate text-base sm:text-lg font-extrabold leading-tight">
              {right.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center justify-end gap-1.5">
              {right.scoreUnit && (
                <span
                  style={{ color: "var(--arena-muted)" }}
                  className="text-sm font-bold"
                >
                  {right.scoreUnit}
                </span>
              )}
              <span className="font-mono text-xl sm:text-2xl font-black tabular-nums leading-none">
                {right.scoreText}
              </span>
            </div>
          </div>
          <span
            aria-hidden="true"
            style={{ backgroundColor: right.color }}
            className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full text-base sm:text-lg font-black shadow-xs ${getContrastBadgeTextClass(
              right.color,
            )}`}
          >
            {getInitial(right.name, "2")}
          </span>
        </div>
      </div>
    );
  }

  if (variant === "ranking") {
    return (
      <div
        role={ariaLabel ? "region" : undefined}
        aria-label={ariaLabel}
        className={`grid w-full max-w-4xl gap-3 sm:grid-cols-2 ${className}`}
      >
        {teams.map((team, idx) => (
          <div
            key={team.id}
            style={{
              backgroundColor: "var(--arena-surface)",
              borderColor: team.color,
            }}
            className="arena-motion flex items-center justify-between rounded-2xl border-l-8 px-4 sm:px-6 py-3.5 sm:py-4 shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xl sm:text-2xl font-black opacity-75">
                #{team.rank ?? idx + 1}
              </span>
              <span className="truncate text-lg sm:text-xl font-bold">
                {team.name}
              </span>
            </div>
            <span className="shrink-0 font-mono text-xl sm:text-2xl font-black tabular-nums">
              {team.scoreText}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      role={ariaLabel ? "region" : undefined}
      aria-label={ariaLabel}
      className={`flex max-w-full items-center gap-2 overflow-x-auto pb-1 snap-x snap-proximity ${className}`}
    >
      {teams.map((team) => {
        const content = (
          <>
            <span
              aria-hidden="true"
              style={{ backgroundColor: team.color }}
              className="h-3 w-3 shrink-0 rounded-full"
            />
            <span className="truncate">{team.name}</span>
            <span
              style={{
                backgroundColor: team.isActive ? undefined : "var(--arena-bg)",
                borderColor: "var(--arena-border)",
              }}
              className={`rounded-md px-2 py-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums ${
                team.isActive ? "bg-black/20" : "border"
              }`}
            >
              {team.scoreText}
            </span>
            {team.selectedTag && (
              <span className="rounded bg-white px-1.5 py-0.5 text-xs font-black text-slate-900">
                {team.selectedTag}
              </span>
            )}
            {team.multiplier && team.multiplier > 1 && (
              <span className="rounded bg-amber-300 px-1.5 py-0.5 text-xs font-black text-slate-950">
                {team.multiplier}x
              </span>
            )}
          </>
        );

        const baseStyle = {
          borderColor: team.isActive ? team.color : "var(--arena-border)",
          backgroundColor: team.isActive ? team.color : "var(--arena-surface)",
          color: team.isActive ? undefined : "var(--arena-text)",
        };

        const activeTextClass = team.isActive ? getContrastBadgeTextClass(team.color) : "";
        const sharedClasses = `arena-motion flex min-h-[44px] shrink-0 snap-start items-center gap-2 rounded-xl border-2 px-3.5 py-1.5 text-sm font-bold shadow-xs ${activeTextClass} ${
          spotlightActive && team.isActive ? "gameshow-spotlight" : ""
        }`;

        if (onSelectTeam) {
          return (
            <button
              key={team.id}
              type="button"
              onClick={() => onSelectTeam(team.id)}
              style={baseStyle}
              className={`${sharedClasses} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600`}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={team.id} style={baseStyle} className={sharedClasses}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

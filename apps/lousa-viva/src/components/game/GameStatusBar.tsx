"use client";

import type { ReactNode } from "react";
import { FEEDBACK_CHIP_CLASSES, type GameFeedbackTone } from "./GameFeedbackBanner";

export interface GameStatusBarProps {
  /** Leading SVG icon representing the board metric. */
  icon?: ReactNode;
  /** Descriptive label for the progress metric. */
  label: string;
  /** Formatted progress counter (e.g., "3/6"). */
  value?: string;
  /** Optional active turn/team pill text. */
  turnLabel?: string;
  /** Team accent color applied to the turn indicator dot/border. */
  turnColor?: string;
  /** Optional live status badge (e.g., mismatch wait or bonus notice). */
  statusBadge?: {
    label: string;
    tone: GameFeedbackTone;
  } | null;
  /** Optional extra trailing slot (e.g., action or secondary badge). */
  trailing?: ReactNode;
  /** Accessible landmark label. */
  ariaLabel?: string;
  /** Additional layout classes. */
  className?: string;
}

/**
 * Shared top status strip for game stages using Option A ("Lousa Limpa Estruturada")
 * surface and border tokens (`--arena-surface`, `--arena-border`).
 */
export function GameStatusBar({
  icon,
  label,
  value,
  turnLabel,
  turnColor,
  statusBadge,
  trailing,
  ariaLabel,
  className = "",
}: GameStatusBarProps) {
  return (
    <div
      role={ariaLabel ? "region" : undefined}
      aria-label={ariaLabel}
      style={{
        backgroundColor: "var(--arena-surface)",
        borderColor: "var(--arena-border)",
        color: "var(--arena-text)",
      }}
      className={`mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage flex-wrap items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 shadow-xs ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {icon && (
          <span
            style={{ color: "var(--arena-muted)" }}
            className="flex shrink-0 items-center"
          >
            {icon}
          </span>
        )}
        <span className="text-sm sm:text-base font-bold truncate">
          {label}
        </span>
        {value && (
          <span
            style={{
              backgroundColor: "var(--arena-bg)",
              borderColor: "var(--arena-border)",
            }}
            className="rounded-lg border px-2.5 py-0.5 font-mono text-sm font-black tabular-nums"
          >
            {value}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {statusBadge && (
          <span
            role="status"
            className={`rounded-full px-3 py-1 text-xs sm:text-sm font-bold ${FEEDBACK_CHIP_CLASSES[statusBadge.tone]}`}
          >
            {statusBadge.label}
          </span>
        )}
        {turnLabel && (
          <span
            style={{
              backgroundColor: "var(--arena-bg)",
              borderColor: turnColor ?? "var(--arena-border)",
              color: "var(--arena-text)",
            }}
            className="inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1 text-xs sm:text-sm font-extrabold shadow-xs"
          >
            {turnColor && (
              <span
                aria-hidden="true"
                style={{ backgroundColor: turnColor }}
                className="h-2.5 w-2.5 shrink-0 rounded-full"
              />
            )}
            <span>{turnLabel}</span>
          </span>
        )}
        {trailing}
      </div>
    </div>
  );
}

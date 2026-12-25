"use client";

import type { ReactNode } from "react";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  InfoCircleIcon,
} from "./GameIcons";

export type GameFeedbackTone = "success" | "warning" | "error" | "info";

/** Shared semantic feedback utility classes used across all game stages. */
export const FEEDBACK_TONE_CLASSES: Record<GameFeedbackTone, string> = {
  success:
    "border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-500/70 dark:bg-emerald-950/80 dark:text-emerald-100",
  warning:
    "border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-500/70 dark:bg-amber-950/80 dark:text-amber-100",
  error:
    "border-red-400 bg-red-50 text-red-950 dark:border-red-500/70 dark:bg-red-950/80 dark:text-red-100",
  info:
    "border-indigo-300 bg-indigo-50 text-indigo-950 dark:border-indigo-500/70 dark:bg-indigo-950/80 dark:text-indigo-100",
};

/** Compact badge variant of the semantic feedback tokens for status chips. */
export const FEEDBACK_CHIP_CLASSES: Record<GameFeedbackTone, string> = {
  success:
    "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  warning:
    "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  error: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  info: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
};

export interface GameFeedbackBannerProps {
  /** Semantic state governing color and default icon. */
  tone: GameFeedbackTone;
  /** Primary feedback message or headline. */
  title: string;
  /** Optional supporting explanation text. */
  detail?: string;
  /** Custom leading icon overriding the default tone icon. */
  icon?: ReactNode;
  /** Optional circular team color dot displayed before the message. */
  accentColor?: string;
  /** Live region semantics (`status` by default). */
  role?: "status" | "alert" | "none";
  /** Accessible label for screen readers. */
  ariaLabel?: string;
  /** Additional classes (e.g., entrance animation). */
  className?: string;
}

/**
 * Shared semantic feedback banner for round results, waiting/locked notices,
 * explanations, and board completion across all game dynamics.
 */
export function GameFeedbackBanner({
  tone,
  title,
  detail,
  icon,
  accentColor,
  role = "status",
  ariaLabel,
  className = "",
}: GameFeedbackBannerProps) {
  const defaultIcon =
    tone === "success" ? (
      <CheckCircleIcon className="h-5 w-5 shrink-0" />
    ) : tone === "info" ? (
      <InfoCircleIcon className="h-5 w-5 shrink-0" />
    ) : (
      <AlertTriangleIcon className="h-5 w-5 shrink-0" />
    );

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={`arena-motion mx-auto flex w-full max-w-7xl 2xl:max-w-page-stage items-center justify-center gap-2.5 rounded-xl border px-4 py-2.5 text-center ${FEEDBACK_TONE_CLASSES[tone]} ${className}`}
    >
      {accentColor && (
        <span
          aria-hidden="true"
          style={{ backgroundColor: accentColor }}
          className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-current/25"
        />
      )}
      {icon ?? defaultIcon}
      <div className="min-w-0 text-left sm:text-center">
        <p className="text-sm sm:text-base font-extrabold leading-snug">
          {title}
        </p>
        {detail && (
          <p className="mt-0.5 text-xs sm:text-sm font-medium opacity-90">
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}

"use client";

import type { ReactNode } from "react";

export interface GameBoardGridProps {
  /** Responsive Tailwind grid column classes (e.g., `grid-cols-2 sm:grid-cols-4`). */
  columnsClass: string;
  /** Maximum container width matching Option A ("Lousa Limpa Estruturada"). */
  maxWidth?: "4xl" | "7xl" | "full";
  /** Fills remaining vertical space in flex column layouts with equal-height rows. */
  fillHeight?: boolean;
  /** Optional ARIA role (e.g., `group`). */
  role?: string;
  /** Accessible label for the board grid. */
  ariaLabel?: string;
  /** Additional utility classes. */
  className?: string;
  children?: ReactNode;
}

const MAX_WIDTH_CLASSES: Record<NonNullable<GameBoardGridProps["maxWidth"]>, string> = {
  "4xl": "max-w-4xl",
  "7xl": "max-w-7xl 2xl:max-w-page-stage",
  full: "max-w-none",
};

/**
 * Shared responsive board grid ensuring uniform spacing, zero overflow,
 * and consistent vertical sizing across all dynamics.
 */
export function GameBoardGrid({
  columnsClass,
  maxWidth = "7xl",
  fillHeight = true,
  role,
  ariaLabel,
  className = "",
  children,
}: GameBoardGridProps) {
  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={`mx-auto grid w-full min-h-0 gap-2.5 sm:gap-3 ${MAX_WIDTH_CLASSES[maxWidth]} ${
        fillHeight ? "flex-1 auto-rows-fr" : ""
      } ${columnsClass} ${className}`}
    >
      {children}
    </div>
  );
}

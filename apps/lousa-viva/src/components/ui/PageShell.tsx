import type { ReactNode } from "react";

/** The four page widths. See `docs/design-system.md`. */
export type PageWidth = "focus" | "reading" | "panel" | "stage";

export const PAGE_WIDTH_CLASS: Record<PageWidth, string> = {
  focus: "max-w-page-focus",
  reading: "max-w-page-reading",
  panel: "max-w-page-panel 2xl:max-w-page-wide",
  stage: "max-w-page-stage",
};

/**
 * Frame of every screen outside the game: one `<main>`, safe margins around
 * notches and gesture bars, and one of the named widths.
 */
export function PageShell({
  width = "panel",
  center = false,
  className = "",
  footer,
  children,
}: {
  width?: PageWidth;
  /** Center the content vertically, for short forms. */
  center?: boolean;
  /** Layout of the content column, such as `space-y-6`. */
  className?: string;
  /** Edge to edge below the content, for sticky bars. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main id="main" className="flex min-h-dvh flex-col bg-page text-content">
      <div
        className={`mobile-safe-shell flex w-full flex-1 flex-col ${center ? "justify-center" : ""}`}
      >
        <div className={`mx-auto w-full ${PAGE_WIDTH_CLASS[width]} ${className}`}>
          {children}
        </div>
      </div>
      {footer}
    </main>
  );
}

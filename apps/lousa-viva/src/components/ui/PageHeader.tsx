"use client";

import type { ReactNode } from "react";
import { useLocale } from "../LocaleProvider";
import { GameButton } from "./GameButton";
import { ArrowLeftIcon } from "./UiIcons";

export interface PageHeaderBack {
  href: string;
  label: string;
  /** Shown below 640px, where the full label does not fit. */
  shortLabel: string;
}

/**
 * Back on the left, brand in the middle and menu on the right, always in the
 * same place, with the page title below. Screen actions go after the header.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  back,
  menu,
  className = "",
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Badges above the title. */
  eyebrow?: ReactNode;
  back?: PageHeaderBack;
  /** `UserMenu`, `PreferencesButton` or the screen's own options. */
  menu?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <header className={className}>
      <div className="no-print grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <div className="justify-self-start">
          {back && (
            <GameButton
              variant="secondary"
              size="sm"
              href={back.href}
              leftIcon={<ArrowLeftIcon />}
            >
              <span className="sm:hidden">{back.shortLabel}</span>
              <span className="hidden sm:inline">{back.label}</span>
            </GameButton>
          )}
        </div>
        <span className="flex min-h-[44px] items-center text-sm font-bold text-content-muted">
          {t.common.appName}
        </span>
        <div className="flex items-center justify-end gap-2 justify-self-end">
          {menu}
        </div>
      </div>
      {eyebrow && (
        <div className="mt-4 flex flex-wrap items-center gap-2">{eyebrow}</div>
      )}
      <h1
        className={`text-2xl font-bold tracking-tight text-content sm:text-3xl ${eyebrow ? "mt-2" : "mt-4"}`}
      >
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1 text-sm text-content-muted sm:text-base">{subtitle}</p>
      )}
      {children}
    </header>
  );
}

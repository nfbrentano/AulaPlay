"use client";

import Link from "next/link";
import type { ReactNode, Ref } from "react";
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
 * same place, with optional navigation below and the page title below that.
 */
export function PageHeader({
  title,
  subtitle,
  eyebrow,
  back,
  menu,
  brandHref,
  leftSlot,
  belowTopBar,
  headerRef,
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
  /** When set, the brand name links back to this path (usually `/`). */
  brandHref?: string;
  /** Additional left-side controls alongside `back` (such as mobile nav trigger). */
  leftSlot?: ReactNode;
  /** Navigation bar rendered inside `<header>` below the top bar. */
  belowTopBar?: ReactNode;
  headerRef?: Ref<HTMLElement>;
  className?: string;
  children?: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <header ref={headerRef} className={className}>
      <div className="no-print grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex items-center gap-2 justify-self-start">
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
          {leftSlot}
        </div>
        {brandHref ? (
          <Link
            href={brandHref}
            className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-control px-2.5 text-sm font-extrabold tracking-tight text-content transition-colors motion-reduce:transition-none hover:text-content-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t.common.appName}
          </Link>
        ) : (
          <span className="flex min-h-[44px] items-center text-sm font-bold text-content-muted">
            {t.common.appName}
          </span>
        )}
        <div className="flex items-center justify-end gap-2 justify-self-end">
          {menu}
        </div>
      </div>
      {belowTopBar && <div className="no-print">{belowTopBar}</div>}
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

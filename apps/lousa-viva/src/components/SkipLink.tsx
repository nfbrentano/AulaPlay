"use client";

import type { MouseEvent } from "react";
import { useLocale } from "@/components/LocaleProvider";

/**
 * First Tab stop of every page. Goes to the content heading, so headers kept
 * inside `<main id="main">` are skipped too; screens without one go to `<main id="main">`.
 */
export function SkipLink() {
  const { t } = useLocale();

  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const target =
      document.querySelector<HTMLElement>("main h1") ??
      document.querySelector<HTMLElement>("main");
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus();
  }

  return (
    <a href="#main" onClick={skip} className="skip-link">
      {t.a11y.skipToContent}
    </a>
  );
}

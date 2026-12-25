"use client";

import { useLocale } from "@/components/LocaleProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { GameButton } from "@/components/ui";

interface PreferencesButtonProps {
  /** `discreet` is the icon-only button of the student screens. */
  appearance?: "menu" | "arena" | "discreet";
  className?: string;
}

export function PreferencesButton({
  appearance = "menu",
  className = "",
}: PreferencesButtonProps) {
  const { t } = useLocale();
  const { openPreferences } = usePreferences();

  if (appearance === "discreet") {
    return (
      <GameButton
        variant="icon"
        size="sm"
        aria-haspopup="dialog"
        aria-label={t.preferences.openBtn}
        title={t.preferences.openBtn}
        onClick={openPreferences}
        className={className}
      >
        <span aria-hidden="true">⚙</span>
      </GameButton>
    );
  }

  return (
    <GameButton
      variant="secondary"
      surface={appearance === "arena" ? "arena" : undefined}
      size="sm"
      aria-haspopup="dialog"
      onClick={openPreferences}
      className={className}
    >
      <span aria-hidden="true">⚙</span> {t.preferences.openBtn}
    </GameButton>
  );
}

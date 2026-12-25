"use client";

import { useLocale } from "@/components/LocaleProvider";
import { useSingleKeyShortcuts } from "@/components/PreferencesProvider";
import { Dialog, GameButton, SpeakerIcon, StopIcon } from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import type { ReadAloud } from "@/lib/use-read-aloud";

interface ReadAloudControlProps {
  reading: ReadAloud;
  surface?: "app" | "arena";
  /** Announces the keyboard shortcut of the board. */
  shortcut?: string;
  className?: string;
}

export function ReadAloudControl({
  reading,
  surface = "app",
  shortcut,
  className = "",
}: ReadAloudControlProps) {
  const { t } = useLocale();
  const singleKeys = useSingleKeyShortcuts();
  const { availability, speaking, blocked, missingLanguage } = reading;

  if (availability === "idle" || availability === "loading") return null;

  if (availability === "unavailable") {
    return (
      <p className={`text-xs font-semibold text-content-muted ${className}`}>
        {formatMessage(t.readAloud.noVoice, {
          language: t.readAloud.languages[missingLanguage ?? "pt"],
        })}
      </p>
    );
  }

  const label = speaking
    ? t.readAloud.stop
    : blocked
      ? t.readAloud.tapToListen
      : t.readAloud.listen;

  return (
    <span className={`inline-flex ${className}`}>
      <GameButton
        variant="secondary"
        surface={surface}
        size="sm"
        leftIcon={speaking ? <StopIcon /> : <SpeakerIcon />}
        aria-keyshortcuts={singleKeys ? shortcut : undefined}
        aria-haspopup={
          availability === "needs_consent" ? "dialog" : undefined
        }
        onClick={(event) => {
          // The cards behind the button also react to clicks.
          event.stopPropagation();
          reading.toggle();
        }}
      >
        {label}
      </GameButton>
      <span role="status" className="sr-only">
        {speaking ? t.readAloud.reading : ""}
      </span>
      {reading.askingConsent && (
        <Dialog
          open
          onClose={reading.closeConsent}
          title={t.readAloud.consentTitle}
          size="sm"
          footer={
            <>
              <GameButton variant="secondary" onClick={reading.closeConsent}>
                {t.common.cancel}
              </GameButton>
              <GameButton variant="primary" onClick={reading.acceptOnlineVoice}>
                {t.readAloud.consentAccept}
              </GameButton>
            </>
          }
        >
          <p className="text-sm">{t.readAloud.consentBody}</p>
        </Dialog>
      )}
    </span>
  );
}

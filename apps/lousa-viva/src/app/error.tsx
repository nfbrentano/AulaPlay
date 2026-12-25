"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { useEffect } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { ErrorState, GameButton, RotateCcwIcon } from "@/components/ui";

export default function ErrorScreen({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLocale();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      layout="page"
      footer={<PreferencesButton appearance="discreet" />}
      title={t.appStates.errorTitle}
      description={t.appStates.errorBody}
      actions={
        <>
          <GameButton variant="secondary" href="/">
            {t.appStates.homeBtn}
          </GameButton>
          <GameButton
            variant="primary"
            leftIcon={<RotateCcwIcon />}
            onClick={reset}
          >
            {t.common.retry}
          </GameButton>
        </>
      }
    />
  );
}

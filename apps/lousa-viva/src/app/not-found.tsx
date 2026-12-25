"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { useLocale } from "@/components/LocaleProvider";
import { ErrorState, GameButton } from "@/components/ui";

export default function NotFound() {
  const { t } = useLocale();

  return (
    <ErrorState
      layout="page"
      footer={<PreferencesButton appearance="discreet" />}
      title={t.appStates.notFoundTitle}
      description={t.appStates.notFoundBody}
      actions={
        <>
          <GameButton variant="secondary" href="/j">
            {t.login.studentPinLink}
          </GameButton>
          <GameButton variant="primary" href="/">
            {t.appStates.homeBtn}
          </GameButton>
        </>
      }
    />
  );
}

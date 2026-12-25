"use client";

import { useLocale } from "@/components/LocaleProvider";
import { ErrorState, GameButton } from "@/components/ui";

export default function NotFound() {
  const { t } = useLocale();

  return (
    <ErrorState
      layout="page"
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

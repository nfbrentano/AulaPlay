"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { useEffect } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { GameButton } from "@/components/ui";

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
    <main
      role="alert"
      className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-center text-center"
    >
      <h1 className="text-2xl font-bold text-content">
        {t.appStates.errorTitle}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {t.appStates.errorBody}
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <GameButton variant="primary" onClick={reset}>
          {t.appStates.retryBtn}
        </GameButton>
        <GameButton variant="secondary" href="/">
          {t.appStates.homeBtn}
        </GameButton>
      </div>
      <PreferencesButton appearance="discreet" className="mt-4 self-center" />
    </main>
  );
}

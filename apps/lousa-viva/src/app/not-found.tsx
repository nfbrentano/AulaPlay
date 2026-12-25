"use client";

import { PreferencesButton } from "@/components/PreferencesButton";
import { useLocale } from "@/components/LocaleProvider";
import { GameButton } from "@/components/ui";

export default function NotFound() {
  const { t } = useLocale();

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-md flex-col justify-center text-center">
      <h1 className="text-2xl font-bold text-content">
        {t.appStates.notFoundTitle}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        {t.appStates.notFoundBody}
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <GameButton variant="primary" href="/">
          {t.appStates.homeBtn}
        </GameButton>
        <GameButton variant="secondary" accent="indigo" href="/j">
          {t.login.studentPinLink}
        </GameButton>
      </div>
      <PreferencesButton appearance="discreet" className="mt-4 self-center" />
    </main>
  );
}

"use client";

import { useLocale } from "@/components/LocaleProvider";

export default function Loading() {
  const { t } = useLocale();

  return (
    <main className="mobile-safe-shell flex min-h-dvh items-center justify-center">
      <progress
        aria-label={t.appStates.loadingAria}
        className="loading-spinner"
      />
    </main>
  );
}

"use client";

import { useLocale } from "@/components/LocaleProvider";
import type { AppLocale } from "@/lib/i18n";

interface LanguageToggleProps {
  className?: string;
}

const LOCALE_OPTIONS: ReadonlyArray<{ id: AppLocale; short: string }> = [
  { id: "pt-BR", short: "PT-BR" },
  { id: "en-US", short: "EN-US" },
];

export function LanguageToggle({ className = "" }: LanguageToggleProps) {
  const { locale, mounted, setLocale, t } = useLocale();
  const activeLocale: AppLocale = mounted ? locale : "pt-BR";

  return (
    <div
      role="group"
      aria-label={t.lang.selectorLabel}
      className={`inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800 ${className}`.trim()}
    >
      {LOCALE_OPTIONS.map((opt) => {
        const isActive = activeLocale === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={mounted ? isActive : opt.id === "pt-BR"}
            aria-label={opt.id === "pt-BR" ? t.lang.switchToPt : t.lang.switchToEn}
            onClick={() => setLocale(opt.id)}
            className={`min-h-[44px] min-w-[44px] rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              isActive
                ? "bg-primary text-on-primary"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            {opt.id === "pt-BR" ? t.lang.ptBr : t.lang.enUs}
          </button>
        );
      })}
    </div>
  );
}

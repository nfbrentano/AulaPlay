"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  APP_LOCALE_STORAGE_KEY,
  applyAppLocaleToDom,
  DEFAULT_APP_LOCALE,
  formatAppDate,
  formatAppNumber,
  getMessages,
  normalizeAppLocale,
  resolveInitialAppLocale,
  saveAppLocalePreference,
  type AppLocale,
  type MessagesDictionary,
} from "@/lib/i18n";

interface LocaleContextValue {
  locale: AppLocale;
  mounted: boolean;
  t: MessagesDictionary;
  setLocale: (next: AppLocale) => void;
  setRoomLocale: (next: AppLocale | null) => void;
  formatDate: (
    dateInput: Date | string | number,
    options?: Intl.DateTimeFormatOptions,
  ) => string;
  formatNumber: (
    value: number,
    options?: Intl.NumberFormatOptions,
  ) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_APP_LOCALE,
  mounted: false,
  t: getMessages(DEFAULT_APP_LOCALE),
  setLocale: () => {},
  setRoomLocale: () => {},
  formatDate: (d, opts) => formatAppDate(d, DEFAULT_APP_LOCALE, opts),
  formatNumber: (n, opts) => formatAppNumber(n, DEFAULT_APP_LOCALE, opts),
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  // Always start in DEFAULT_APP_LOCALE so SSR HTML matches initial client hydration HTML cleanly
  const [locale, setLocaleState] = useState<AppLocale>(DEFAULT_APP_LOCALE);
  const [roomLocaleOverride, setRoomLocaleOverride] =
    useState<AppLocale | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = resolveInitialAppLocale();
    setLocaleState(initial);
    applyAppLocaleToDom(initial);
    setMounted(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== APP_LOCALE_STORAGE_KEY) return;
      const next = normalizeAppLocale(event.newValue) ?? DEFAULT_APP_LOCALE;
      setLocaleState(next);
      applyAppLocaleToDom(next);
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    setRoomLocaleOverride(null);
    setLocaleState(next);
    saveAppLocalePreference(next);
  }, []);

  const setRoomLocale = useCallback((next: AppLocale | null) => {
    setRoomLocaleOverride(next);
    applyAppLocaleToDom(next ?? locale);
  }, [locale]);

  const effectiveLocale = roomLocaleOverride ?? locale;

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale: effectiveLocale,
      mounted,
      t: getMessages(effectiveLocale),
      setLocale,
      setRoomLocale,
      formatDate: (dateInput, options) =>
        formatAppDate(dateInput, effectiveLocale, options),
      formatNumber: (val, options) =>
        formatAppNumber(val, effectiveLocale, options),
    }),
    [effectiveLocale, mounted, setLocale, setRoomLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}

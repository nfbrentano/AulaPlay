export type AppLocale = "pt-BR" | "en-US";

export const APP_LOCALE_STORAGE_KEY = "lousa:locale";
export const DEFAULT_APP_LOCALE: AppLocale = "pt-BR";

export type DeepStringDictionary<T> = {
  [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Record<string, unknown>
      ? DeepStringDictionary<T[K]>
      : never;
};

/**
 * Normalizes a candidate locale string into a supported `AppLocale`, or null.
 */
export function normalizeAppLocale(raw: unknown): AppLocale | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "en" || cleaned === "en-us" || cleaned.startsWith("en-")) {
    return "en-US";
  }
  if (cleaned === "pt" || cleaned === "pt-br" || cleaned.startsWith("pt-")) {
    return "pt-BR";
  }
  return null;
}

/**
 * Reads the `?lang=` query parameter when running in a browser.
 */
export function resolveLocaleFromSearch(search?: string): AppLocale | null {
  if (typeof window === "undefined" && search === undefined) return null;
  try {
    const rawSearch = search ?? window.location.search;
    if (!rawSearch) return null;
    const params = new URLSearchParams(rawSearch);
    return normalizeAppLocale(params.get("lang"));
  } catch {
    return null;
  }
}

/**
 * Reads the saved teacher locale from localStorage (defaults to `"pt-BR"`).
 */
export function resolveInitialAppLocale(): AppLocale {
  const fromQuery = resolveLocaleFromSearch();
  if (fromQuery) return fromQuery;

  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(APP_LOCALE_STORAGE_KEY);
      const normalized = normalizeAppLocale(saved);
      if (normalized) return normalized;
    } catch {
      // Ignore storage access errors
    }
  }

  return DEFAULT_APP_LOCALE;
}

/**
 * Persists the teacher locale preference to localStorage and updates `<html lang>`.
 */
export function saveAppLocalePreference(locale: AppLocale): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(APP_LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage quota errors
    }
  }
  applyAppLocaleToDom(locale);
}

/**
 * Updates `<html lang>` on the active document without writing to localStorage.
 */
export function applyAppLocaleToDom(locale: AppLocale): void {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = locale;
  }
}

/**
 * Replaces `{placeholder}` tokens inside a translated template string.
 */
export function formatMessage(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) => {
    const val = params[key];
    return val === undefined ? full : String(val);
  });
}

/**
 * Formats dates according to the active locale (e.g. `22/12/2026` vs `Dec 22, 2026`).
 */
export function formatAppDate(
  dateInput: Date | string | number,
  locale: AppLocale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date =
    dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return String(dateInput);
  }
  // Intl rejects dateStyle/timeStyle combined with individual date fields.
  const usesStyles = Boolean(options?.dateStyle || options?.timeStyle);
  return new Intl.DateTimeFormat(
    locale,
    usesStyles
      ? options
      : { month: "short", day: "numeric", year: "numeric", ...options },
  ).format(date);
}

/**
 * Formats numbers according to the active locale (e.g. `1.250` in pt-BR vs `1,250` in en-US).
 */
export function formatAppNumber(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

export interface DictionaryKeyParityIssue {
  kind: "missing_in_target" | "extra_in_target" | "empty_value";
  keyPath: string;
}

/**
 * Recursively verifies 1:1 key parity and non-empty strings between a canonical dictionary
 * (`pt-BR`) and a target dictionary (`en-US`).
 */
export function auditDictionaryKeyParity(
  reference: Record<string, unknown>,
  target: Record<string, unknown>,
  prefix = "",
): DictionaryKeyParityIssue[] {
  const issues: DictionaryKeyParityIssue[] = [];
  const refKeys = new Set(Object.keys(reference));
  const targetKeys = new Set(Object.keys(target));

  for (const key of refKeys) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    const refVal = reference[key];
    if (!(key in target)) {
      issues.push({ kind: "missing_in_target", keyPath: fullPath });
      continue;
    }
    const targetVal = target[key];
    if (
      typeof refVal === "object" &&
      refVal !== null &&
      !Array.isArray(refVal) &&
      typeof targetVal === "object" &&
      targetVal !== null &&
      !Array.isArray(targetVal)
    ) {
      issues.push(
        ...auditDictionaryKeyParity(
          refVal as Record<string, unknown>,
          targetVal as Record<string, unknown>,
          fullPath,
        ),
      );
    } else if (typeof targetVal !== "string" || targetVal.trim().length === 0) {
      issues.push({ kind: "empty_value", keyPath: fullPath });
    }
  }

  for (const key of targetKeys) {
    if (!refKeys.has(key)) {
      const fullPath = prefix ? `${prefix}.${key}` : key;
      issues.push({ kind: "extra_in_target", keyPath: fullPath });
    }
  }

  return issues;
}

import { COLOR_TOKENS } from "@/lib/design-tokens";

export type AppTheme = "light" | "dark";
export type AppThemePreference = "auto" | AppTheme;

export const APP_THEME_STORAGE_KEY = "lousa:app-theme";

/** Browser chrome color (`theme-color`) for each effective theme. */
export const THEME_COLORS: Record<AppTheme, string> = {
  light: COLOR_TOKENS.light.primary,
  dark: COLOR_TOKENS.dark.page,
};

const THEME_COLOR_META_ID = "aulaplay-theme-color";

/** Keeps the choice for the session when localStorage is blocked. */
let sessionPreference: AppThemePreference | null = null;

export function loadAppThemePreference(): AppThemePreference {
  if (typeof window === "undefined") return "auto";
  if (sessionPreference) return sessionPreference;
  try {
    const stored = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    // Ignore storage errors in restricted browsers
  }
  return "auto";
}

export function resolveAppTheme(preference: AppThemePreference): AppTheme {
  if (preference !== "auto") return preference;
  try {
    if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // No window or matchMedia
  }
  return "light";
}

export function resolveInitialAppTheme(): AppTheme {
  return resolveAppTheme(loadAppThemePreference());
}

export function saveAppThemePreference(preference: AppThemePreference): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, preference);
    sessionPreference = null;
  } catch {
    sessionPreference = preference;
  }
}

export function applyAppThemeToDom(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  if (root.style) root.style.colorScheme = theme;
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute("content", theme);

  if (!document.head || !document.getElementById) return;
  let meta = document.getElementById(THEME_COLOR_META_ID);
  if (!meta) {
    meta = document.createElement("meta");
    meta.id = THEME_COLOR_META_ID;
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", THEME_COLORS[theme]);
}

/** Runs before first paint: theme, browser colors and reduced motion. */
export const THEME_PRE_HYDRATION_SCRIPT = `(function(){var w=window,h=document.documentElement;function get(k){try{return w.localStorage.getItem(k)}catch(e){return null}}function sys(q){try{return w.matchMedia(q).matches}catch(e){return false}}try{var t=get("${APP_THEME_STORAGE_KEY}");var d=t==="dark"||(t!=="light"&&sys("(prefers-color-scheme: dark)"));var v=d?"dark":"light";h.classList.toggle("dark",d);h.style.colorScheme=v;var c=document.querySelector('meta[name="color-scheme"]');if(c)c.setAttribute("content",v);var m=document.createElement("meta");m.id="${THEME_COLOR_META_ID}";m.name="theme-color";m.content=d?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";document.head.appendChild(m);if(get("lousa:motion")==="reduced"||sys("(prefers-reduced-motion: reduce)"))h.setAttribute("data-motion","reduced")}catch(e){}})();`;

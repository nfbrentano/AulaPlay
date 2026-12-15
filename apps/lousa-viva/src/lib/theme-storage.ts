export type AppTheme = "light" | "dark";

export const APP_THEME_STORAGE_KEY = "lousa:app-theme";

export function resolveInitialAppTheme(): AppTheme {
  if (typeof window === "undefined") {
    return "light";
  }
  try {
    const stored = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") {
      return stored;
    }
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // Ignore storage / matchMedia errors in restricted browsers
  }
  return "light";
}

export function saveAppThemePreference(theme: AppTheme): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function applyAppThemeToDom(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", theme);
  }
}

export const THEME_PRE_HYDRATION_SCRIPT = `(function(){try{var t=localStorage.getItem("${APP_THEME_STORAGE_KEY}");var d=t==="dark"||(t!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content","dark");}}catch(e){}})();`;

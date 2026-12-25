"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  applyAppThemeToDom,
  loadAppThemePreference,
  resolveAppTheme,
  saveAppThemePreference,
  type AppTheme,
  type AppThemePreference,
} from "@/lib/theme-storage";

interface ThemeContextValue {
  /** Effective theme on screen. */
  theme: AppTheme;
  /** What the user chose; "auto" follows the system. */
  preference: AppThemePreference;
  mounted: boolean;
  setPreference: (next: AppThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  preference: "auto",
  mounted: false,
  setPreference: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<AppThemePreference>("auto");
  const [theme, setTheme] = useState<AppTheme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setPreferenceState(loadAppThemePreference());
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const apply = () => {
      const next = resolveAppTheme(preference);
      setTheme(next);
      applyAppThemeToDom(next);
    };
    apply();

    if (preference !== "auto" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [mounted, preference]);

  const setPreference = useCallback((next: AppThemePreference) => {
    saveAppThemePreference(next);
    setPreferenceState(next);
  }, []);

  return (
    <ThemeContext.Provider
      value={{ theme, preference, mounted, setPreference }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

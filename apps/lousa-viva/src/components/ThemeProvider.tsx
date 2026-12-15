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
  APP_THEME_STORAGE_KEY,
  applyAppThemeToDom,
  resolveInitialAppTheme,
  saveAppThemePreference,
  type AppTheme,
} from "@/lib/theme-storage";

interface ThemeContextValue {
  theme: AppTheme;
  mounted: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = resolveInitialAppTheme();
    setThemeState(initial);
    applyAppThemeToDom(initial);
    setMounted(true);

    if (typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = (event: MediaQueryListEvent) => {
      try {
        const stored = window.localStorage.getItem(APP_THEME_STORAGE_KEY);
        if (stored === "light" || stored === "dark") {
          return;
        }
      } catch {
        // Ignore storage read errors
      }
      const next: AppTheme = event.matches ? "dark" : "light";
      setThemeState(next);
      applyAppThemeToDom(next);
    };

    mq.addEventListener("change", onSystemChange);
    return () => {
      mq.removeEventListener("change", onSystemChange);
    };
  }, []);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    saveAppThemePreference(next);
    applyAppThemeToDom(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: AppTheme = prev === "dark" ? "light" : "dark";
      saveAppThemePreference(next);
      applyAppThemeToDom(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, mounted, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

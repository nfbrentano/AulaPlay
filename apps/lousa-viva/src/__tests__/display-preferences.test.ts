import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

function installWindow(storage: Storage, systemDark = false) {
  vi.stubGlobal("window", {
    localStorage: storage,
    matchMedia: (query: string) => ({
      matches: query.includes("dark") && systemDark,
    }),
  });
}

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

const blockedStorage: Storage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("display preferences", () => {
  it("CA01: without a saved choice the theme follows the system", async () => {
    installWindow(memoryStorage(), true);
    const theme = await import("@/lib/theme-storage");
    expect(theme.loadAppThemePreference()).toBe("auto");
    expect(theme.resolveInitialAppTheme()).toBe("dark");
    installWindow(memoryStorage(), false);
    expect(theme.resolveInitialAppTheme()).toBe("light");
  });

  it("CA02: keeps a light/dark choice saved by the previous version", async () => {
    installWindow(memoryStorage({ "lousa:app-theme": "dark" }), false);
    const theme = await import("@/lib/theme-storage");
    expect(theme.loadAppThemePreference()).toBe("dark");
    expect(theme.resolveInitialAppTheme()).toBe("dark");
    theme.saveAppThemePreference("auto");
    expect(theme.resolveInitialAppTheme()).toBe("light");
  });

  it("CA07: with blocked storage, choices last for the session without errors", async () => {
    installWindow(blockedStorage, true);
    const theme = await import("@/lib/theme-storage");
    const prefs = await import("@/lib/display-preferences");

    expect(theme.resolveInitialAppTheme()).toBe("dark");
    theme.saveAppThemePreference("light");
    expect(theme.resolveInitialAppTheme()).toBe("light");

    const listener = vi.fn();
    const unsubscribe = prefs.subscribeSound(listener);
    prefs.setSoundMuted(true);
    expect(prefs.isSoundMuted()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();

    expect(prefs.isReducedMotion()).toBe(false);
    prefs.saveMotionPreference("reduced");
    expect(prefs.isReducedMotion()).toBe(true);
  });

  it("CA08: the pre-paint script applies theme, browser color and motion", async () => {
    const theme = await import("@/lib/theme-storage");
    const root = {
      classList: { toggle: vi.fn() },
      style: {} as Record<string, string>,
      setAttribute: vi.fn(),
    };
    const appended: Array<{ name?: string; content?: string }> = [];
    vi.stubGlobal("document", {
      documentElement: root,
      head: { appendChild: (node: object) => appended.push(node) },
      querySelector: () => null,
      createElement: () => ({}),
    });
    const storage = memoryStorage({
      "lousa:app-theme": "dark",
      "lousa:motion": "reduced",
    });
    vi.stubGlobal("window", { localStorage: storage });

    new Function(theme.THEME_PRE_HYDRATION_SCRIPT)();

    expect(root.classList.toggle).toHaveBeenCalledWith("dark", true);
    expect(root.style.colorScheme).toBe("dark");
    expect(appended[0]).toMatchObject({
      name: "theme-color",
      content: theme.THEME_COLORS.dark,
    });
    expect(root.setAttribute).toHaveBeenCalledWith("data-motion", "reduced");
  });
});

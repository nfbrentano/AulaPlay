import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { saveMatchState } from "@/lib/match-storage";
import { createInitialMatchState } from "@/lib/game-engine";

let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => mockedPathname,
}));

import { AdminClient } from "@/components/AdminClient";
import { ArenaClient } from "@/components/ArenaClient";
import { CompleteSignupClient } from "@/components/CompleteSignupClient";
import { DashboardClient } from "@/components/DashboardClient";
import { HistoryClient } from "@/components/HistoryClient";
import { LaunchClient } from "@/components/LaunchClient";
import { LauncherClient } from "@/components/LauncherClient";
import { LobbyClient } from "@/components/LobbyClient";
import { LoginClient } from "@/components/LoginClient";
import { ResultsClient } from "@/components/ResultsClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import { APP_THEME_STORAGE_KEY } from "@/lib/theme-storage";

function makeSampleSession(sessionId: string): PublicGameSession {
  return {
    sessionId,
    source: "demo",
    createdAt: "2026-12-15T12:00:00.000Z",
    expiresAt: "2026-12-15T16:00:00.000Z",
    gameDeck: {
      deckId: "deck_1",
      lessonId: "lesson_1",
      contentHash: "hash_1",
      title: "Fotossíntese no Ensino Fundamental",
      metadata: {
        subject: "Ciências",
        grade: "7º Ano",
        bnccCodes: ["EF07CI02"],
        extractionMode: "deterministic",
      },
      createdAt: "2026-12-15T12:00:00.000Z",
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual gás é absorvido na fotossíntese?",
          options: [
            { id: "A", text: "Dióxido de carbono" },
            { id: "B", text: "Oxigênio" },
            { id: "C", text: "Nitrogênio" },
            { id: "D", text: "Hélio" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
      ],
    },
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function installSimulatedBrowserWindow(
  pathname: string,
  sessionId?: string,
  storedTheme?: "light" | "dark",
) {
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();

  if (sessionId) {
    const matchState = createInitialMatchState(makeSampleSession(sessionId));
    saveMatchState(matchState, { local: localStorage, session: sessionStorage });
  }
  if (storedTheme) {
    localStorage.setItem(APP_THEME_STORAGE_KEY, storedTheme);
  }

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      location: {
        pathname,
        search: "",
        hash: "",
        origin: "https://aulaplay-web.web.app",
        href: `https://aulaplay-web.web.app${pathname}`,
      },
      localStorage,
      sessionStorage,
      matchMedia: () => ({
        matches: true,
        media: "(min-width: 1024px)",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    },
  });
}

describe("SSR vs Client Hydration Parity (React #418 prevention)", () => {
  beforeEach(() => {
    delete (globalThis as { window?: unknown }).window;
    mockedPathname = "/";
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("CT01: LobbyClient produces identical initial HTML on SSR and client hydration even with saved match in localStorage", () => {
    mockedPathname = "/lobby/session";
    const ssrHtml = renderToString(
      createElement(LobbyClient, {
        sessionId: "session",
        initialSession: null,
      }),
    );
    expect(ssrHtml).toContain("Carregando lobby");

    mockedPathname = "/lobby/sess_saved_123";
    installSimulatedBrowserWindow("/lobby/sess_saved_123", "sess_saved_123");

    const clientHydrationHtml = renderToString(
      createElement(LobbyClient, {
        sessionId: "session",
        initialSession: null,
      }),
    );

    expect(clientHydrationHtml).toBe(ssrHtml);
  });

  it("CT01b: LobbyClient still renders immediately when initialSession is provided (SSR/Node mode)", () => {
    const sample = makeSampleSession("sess_ssr_1");
    const ssrHtml = renderToString(
      createElement(LobbyClient, {
        sessionId: "sess_ssr_1",
        initialSession: sample,
      }),
    );
    expect(ssrHtml).toContain("Fotossíntese no Ensino Fundamental");
    expect(ssrHtml).toContain("Começar o jogo");

    installSimulatedBrowserWindow("/lobby/sess_ssr_1");
    const clientHtml = renderToString(
      createElement(LobbyClient, {
        sessionId: "sess_ssr_1",
        initialSession: sample,
      }),
    );
    expect(clientHtml).toBe(ssrHtml);
  });

  it("CT02: all active route client components produce identical SSR and initial client hydration HTML", () => {
    const cases: Array<{
      name: string;
      ssrPathname: string;
      clientPathname: string;
      sessionIdInStorage?: string;
      render: () => ReturnType<typeof createElement>;
    }> = [
      {
        name: "LauncherClient",
        ssrPathname: "/",
        clientPathname: "/",
        render: () => createElement(LauncherClient, { simulatorEnabled: true }),
      },
      {
        name: "LoginClient",
        ssrPathname: "/login",
        clientPathname: "/login",
        render: () => createElement(LoginClient, {}),
      },
      {
        name: "CompleteSignupClient",
        ssrPathname: "/concluir-cadastro",
        clientPathname: "/concluir-cadastro",
        render: () => createElement(CompleteSignupClient),
      },
      {
        name: "HistoryClient",
        ssrPathname: "/history",
        clientPathname: "/history",
        render: () => createElement(HistoryClient),
      },
      {
        name: "DashboardClient",
        ssrPathname: "/dashboard",
        clientPathname: "/dashboard",
        render: () => createElement(DashboardClient),
      },
      {
        name: "AdminClient",
        ssrPathname: "/admin",
        clientPathname: "/admin",
        render: () => createElement(AdminClient),
      },
      {
        name: "LaunchClient",
        ssrPathname: "/launch",
        clientPathname: "/launch",
        render: () =>
          createElement(LaunchClient, {
            allowedStacyOrigins: ["https://app.e-stacy.com.br"],
          }),
      },
      {
        name: "ArenaClient",
        ssrPathname: "/play/session",
        clientPathname: "/play/sess_saved_123",
        sessionIdInStorage: "sess_saved_123",
        render: () =>
          createElement(ArenaClient, {
            sessionId: "session",
            initialSession: null,
          }),
      },
      {
        name: "ResultsClient",
        ssrPathname: "/results/session",
        clientPathname: "/results/sess_saved_123",
        sessionIdInStorage: "sess_saved_123",
        render: () =>
          createElement(ResultsClient, {
            sessionId: "session",
            initialSummary: null,
            initialSession: null,
          }),
      },
    ];

    for (const testCase of cases) {
      delete (globalThis as { window?: unknown }).window;
      mockedPathname = testCase.ssrPathname;
      const ssrHtml = renderToString(
        createElement(ThemeProvider, null, testCase.render()),
      );

      mockedPathname = testCase.clientPathname;
      installSimulatedBrowserWindow(
        testCase.clientPathname,
        testCase.sessionIdInStorage,
        "dark",
      );
      const clientHtml = renderToString(
        createElement(ThemeProvider, null, testCase.render()),
      );

      expect(clientHtml, `Hydration mismatch in ${testCase.name}`).toBe(
        ssrHtml,
      );
    }
  });
});

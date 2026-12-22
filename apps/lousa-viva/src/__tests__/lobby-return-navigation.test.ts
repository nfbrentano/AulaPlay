import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/lobby/sess_return_test",
}));

import { LobbyClient } from "@/components/LobbyClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import {
  createInitialMatchState,
  gameReducer,
  resetMatchStateToLobby,
} from "@/lib/game-engine";
import {
  auditDictionaryKeyParity,
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
} from "@/lib/i18n";
import { loadMatchState, saveMatchState } from "@/lib/match-storage";

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function makeSampleSession(sessionId = "sess_return_test"): PublicGameSession {
  return {
    sessionId,
    source: "demo",
    createdAt: "2026-12-22T12:00:00.000Z",
    expiresAt: "2026-12-22T16:00:00.000Z",
    gameDeck: {
      deckId: "deck_ret",
      lessonId: "lesson_ret",
      contentHash: "hash_ret",
      title: "Energia e Transformações",
      metadata: {
        subject: "Ciências",
        grade: "8º Ano",
        bnccCodes: ["EF08CI01"],
        extractionMode: "deterministic",
      },
      createdAt: "2026-12-22T12:00:00.000Z",
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual é a unidade de energia no SI?",
          options: [
            { id: "A", text: "Joule" },
            { id: "B", text: "Watt" },
            { id: "C", text: "Newton" },
            { id: "D", text: "Pascal" },
          ],
          correctOptionId: "A",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
        {
          id: "q2",
          type: "multiple_choice",
          prompt: "Qual grandeza mede a potência elétrica?",
          options: [
            { id: "A", text: "Volt" },
            { id: "B", text: "Watt" },
            { id: "C", text: "Ohm" },
            { id: "D", text: "Ampère" },
          ],
          correctOptionId: "B",
          timeLimitSeconds: 30,
          points: 100,
          confidence: "high",
        },
      ],
    },
  };
}

describe("Voltar para o lobby e retomar partida (SDD 2026-12-22)", () => {
  const origWindow = globalThis.window;
  const origDocument = globalThis.document;

  beforeEach(() => {
    const localStorageMock = makeMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        location: { search: "", origin: "https://lousaviva.test", pathname: "/" },
        localStorage: localStorageMock,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { documentElement: { lang: "pt-BR" } },
    });
  });

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: origWindow,
      });
    }
    if (origDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: origDocument,
      });
    }
  });

  it("CT01 & CT06: LobbyClient always renders header return link to / when safeReturnUrl is absent, and honors safeReturnUrl when provided", () => {
    const session = makeSampleSession();

    const htmlNoReturn = renderToString(
      createElement(
        ThemeProvider,
        null,
        createElement(
          LocaleProvider,
          null,
          createElement(LobbyClient, {
            sessionId: session.sessionId,
            initialSession: session,
          }),
        ),
      ),
    );
    expect(htmlNoReturn).toContain('href="/"');
    expect(htmlNoReturn).toContain("Voltar ao Início");
    expect(htmlNoReturn).toContain("min-h-[44px]");

    const htmlWithReturn = renderToString(
      createElement(
        ThemeProvider,
        null,
        createElement(
          LocaleProvider,
          null,
          createElement(LobbyClient, {
            sessionId: session.sessionId,
            initialSession: session,
            safeReturnUrl: "https://stacy.example.com/lesson/123",
          }),
        ),
      ),
    );
    expect(htmlWithReturn).toContain(
      'href="https://stacy.example.com/lesson/123"',
    );
    expect(htmlWithReturn).toContain("Voltar para a Aula");
    expect(htmlWithReturn).not.toContain("Voltar ao Início");
  });

  it("CT02 & CT03: ArenaClient exposes Back to Lobby button with confirmation modal and preserves match state offline", () => {
    const componentsDir = path.resolve(process.cwd(), "src/components");
    const arenaSource = [
      fs.readFileSync(path.join(componentsDir, "ArenaClient.tsx"), "utf8"),
      ...fs
        .readdirSync(path.join(componentsDir, "arena"))
        .map((f) => fs.readFileSync(path.join(componentsDir, "arena", f), "utf8")),
    ].join("\n");

    expect(arenaSource).toContain("t.arena.backToLobbyBtn");
    expect(arenaSource).toContain("t.arena.backToLobbyConfirmTitle");
    expect(arenaSource).toContain("t.arena.backToLobbyConfirmBody");
    expect(arenaSource).toContain("t.arena.backToLobbyCancelAction");
    expect(arenaSource).toContain("t.arena.backToLobbyConfirmAction");
    expect(arenaSource).toContain("router.push(`/lobby/${state.sessionId}`)");
    expect(arenaSource).toContain("paused: true");
    expect(arenaSource).toContain('aria-labelledby="arena-back-lobby-title"');
    expect(arenaSource).toContain('closedby: "any"');

    // Simulate active match state persisted with score & progress on return to lobby
    let state = createInitialMatchState(makeSampleSession());
    state = gameReducer(state, { type: "START_GAME", nowMs: 1_000 });
    state = gameReducer(state, {
      type: "SELECT_TEAM_OPTION",
      teamId: state.teams[0]!.id,
      optionId: "A",
    });
    state = gameReducer(state, { type: "REVEAL_ANSWER" });
    state = gameReducer(state, { type: "ADVANCE_STEP" });
    const pausedSnapshot = { ...state, paused: true };
    saveMatchState(pausedSnapshot);

    const reloaded = loadMatchState(state.sessionId);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.phase).toBe("SCOREBOARD");
    expect(reloaded?.paused).toBe(true);
    expect(reloaded?.teams[0]?.score).toBeGreaterThan(0);

    // Switching dynamic from an in-progress snapshot via resetMatchStateToLobby cleans incompatible state
    const resetBeforeSwitch = resetMatchStateToLobby(reloaded!);
    const switched = gameReducer(resetBeforeSwitch, {
      type: "SET_DYNAMIC",
      dynamic: "tug_of_war",
    });
    expect(switched.phase).toBe("LOBBY");
    expect(switched.dynamic).toBe("tug_of_war");
    expect(switched.teams).toHaveLength(2);
    expect(switched.teams[0]?.score).toBe(0);
  });

  it("CT04, CT05 & CT08: LobbyClient exposes resume/new match controls cleanly and Arena/Gameshow buttons meet 44px touch target & focus rules", () => {
    const lobbySource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const componentsDir = path.resolve(process.cwd(), "src/components");
    const arenaSource = [
      fs.readFileSync(path.join(componentsDir, "ArenaClient.tsx"), "utf8"),
      ...fs
        .readdirSync(path.join(componentsDir, "arena"))
        .map((f) => fs.readFileSync(path.join(componentsDir, "arena", f), "utf8")),
    ].join("\n");
    const gameshowSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/GameshowBonusStage.tsx"),
      "utf8",
    );

    expect(lobbySource).toContain("hasInProgressMatch");
    expect(lobbySource).toContain("handleContinueGame");
    expect(lobbySource).toContain("shouldResetMatchForLobbyAction");
    expect(lobbySource).toContain("t.lobby.resumeBannerTitle");
    expect(lobbySource).toContain("t.lobby.continueGameBtn");
    expect(lobbySource).toContain("t.lobby.newMatchBtn");
    expect(lobbySource).toContain("loadMatchState(sessionId)");

    const gameButtonSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ui/GameButton.tsx"),
      "utf8",
    );

    // Unified touch-target (>= 44px) and visible focus styling via GameButton across Lobby, Arena and Gameshow stage
    expect(gameButtonSource).toContain("min-h-[44px]");
    expect(gameButtonSource).toContain("focus-visible:outline");
    expect(lobbySource).toContain("GameButton");
    expect(arenaSource).toContain("GameButton");
    expect(gameshowSource).toContain("GameButton");
  });

  it("CT09: translates all new return/resume labels cleanly in EN-US with full key parity", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );
    expect(EN_US_MESSAGES.lobby.headerBackHomeBtn).toBe("Back to Home");
    expect(EN_US_MESSAGES.lobby.continueGameBtn).toBe("Continue Match");
    expect(EN_US_MESSAGES.lobby.newMatchBtn).toBe("New Match");
    expect(EN_US_MESSAGES.arena.backToLobbyBtn).toBe("Back to Lobby");
    expect(EN_US_MESSAGES.arena.backToLobbyConfirmTitle).toBe(
      "Return to Lobby?",
    );
  });
});

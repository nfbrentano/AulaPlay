import type { PublicGameSession } from "@lousa-viva/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listArenaShortcuts } from "@/lib/arena-shortcuts";
import { handleArenaKeyPress } from "@/lib/arena-view-model";
import { COLOR_TOKENS, ARENA_THEME_TOKENS } from "@/lib/design-tokens";
import { setSingleKeyShortcuts } from "@/lib/display-preferences";
import {
  createInitialMatchState,
  gameReducer,
  mapArenaKeyToCommand,
  type MatchState,
} from "@/lib/game-engine";
import { getMessages } from "@/lib/i18n";
import { getContrastRatio } from "@/lib/option-palette";
import { getRouteTitle } from "@/lib/route-title";

function createTestSession(): PublicGameSession {
  const now = "2026-11-25T18:00:00.000Z";
  const expires = "2026-11-26T18:00:00.000Z";
  return {
    sessionId: "sess_test_arena",
    source: "demo",
    returnUrl: "https://beta.e-stacy.com.br/aula/1",
    createdAt: now,
    expiresAt: expires,
    gameDeck: {
      deckId: "deck_test",
      lessonId: "lsn_test",
      contentHash: "a".repeat(64),
      title: "Sistema Solar",
      metadata: {
        subject: "Ciências",
        grade: "6º Ano EF",
        bnccCodes: ["EF06CI05"],
        extractionMode: "deterministic",
      },
      createdAt: now,
      questions: [
        {
          id: "q1",
          type: "multiple_choice",
          prompt: "Qual é o Planeta Vermelho?",
          options: [
            { id: "A", text: "Vênus" },
            { id: "B", text: "Marte" },
            { id: "C", text: "Saturno" },
            { id: "D", text: "Netuno" },
          ],
          correctOptionId: "B",
          explanation: "O óxido de ferro dá a coloração avermelhada a Marte.",
          bnccCode: "EF06CI05",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "high",
        },
        {
          id: "q2",
          type: "multiple_choice",
          prompt: "Qual é o maior planeta?",
          options: [
            { id: "A", text: "Terra" },
            { id: "B", text: "Marte" },
            { id: "C", text: "Saturno" },
            { id: "D", text: "Júpiter" },
          ],
          correctOptionId: "D",
          explanation: "Júpiter é o maior gigante gasoso do Sistema Solar.",
          bnccCode: "EF06CI05",
          timeLimitSeconds: 30,
          points: 1000,
          confidence: "needs_review",
        },
      ],
    },
  };
}

function startState(): MatchState {
  return gameReducer(createInitialMatchState(createTestSession()), {
    type: "START_GAME",
    nowMs: 0,
  });
}

function press(key: string, state: MatchState, target: unknown = null) {
  const handlers = {
    dispatchAction: vi.fn(),
    toggleMute: vi.fn(),
    toggleFullscreen: vi.fn(),
    openShortcuts: vi.fn(),
  };
  handleArenaKeyPress(
    { key, target, preventDefault: vi.fn() } as unknown as KeyboardEvent,
    state,
    handlers,
  );
  return handlers;
}

const calls = (handlers: ReturnType<typeof press>) =>
  Object.values(handlers).reduce((n, fn) => n + fn.mock.calls.length, 0);

afterEach(() => setSingleKeyShortcuts(true));

describe("Atalhos descobríveis", () => {
  it("CT05: a ajuda lista só teclas que o jogo trata na hora", () => {
    const state = startState();
    const listed = listArenaShortcuts(state, true).filter(
      (entry) => entry.action !== "OPEN_HELP" && entry.action !== "CLOSE",
    );
    expect(listed.length).toBeGreaterThan(0);
    for (const entry of listed) {
      for (const key of entry.keys) {
        expect(mapArenaKeyToCommand(key, state)?.kind).toBe(entry.action);
      }
    }
  });

  it("CT05: ? abre a ajuda", () => {
    expect(press("?", startState()).openShortcuts).toHaveBeenCalledOnce();
  });

  it("CT06: em campo de texto, ?, m e f não disparam", () => {
    for (const key of ["?", "m", "f"]) {
      expect(calls(press(key, startState(), { tagName: "INPUT" }))).toBe(0);
    }
  });

  it("CT11: desligados, M, F, 1 e ? não fazem nada; Espaço continua", () => {
    setSingleKeyShortcuts(false);
    const state = startState();
    for (const key of ["m", "f", "1", "?"]) {
      expect(calls(press(key, state))).toBe(0);
    }
    expect(calls(press(" ", state))).toBe(1);
    const keys = listArenaShortcuts(state, false).flatMap((e) => e.keys);
    expect(keys.filter((k) => k.length === 1 && k !== " ")).toEqual([]);
  });
});

describe("Título por rota e foco", () => {
  const routes = [
    "/",
    "/login",
    "/concluir-cadastro",
    "/lobby/abc",
    "/play/abc",
    "/results/abc",
    "/j/123456",
    "/dashboard",
    "/history",
    "/admin",
    "/library",
    "/nada",
  ];

  it("CT12: cada rota tem título próprio nos dois idiomas", () => {
    for (const locale of ["pt-BR", "en-US"] as const) {
      const titles = routes.map((r) => getRouteTitle(r, getMessages(locale)));
      expect(new Set(titles).size).toBe(routes.length);
    }
    expect(getRouteTitle("/results/abc/", getMessages("pt-BR"))).toBe(
      "Resultados — AulaPlay",
    );
  });

  it("CA03: o anel de foco tem contraste >= 3:1 nos dois temas", () => {
    for (const theme of ["light", "dark"] as const) {
      const { focus, page, surface } = COLOR_TOKENS[theme];
      const arena = ARENA_THEME_TOKENS[theme];
      for (const bg of [page, surface, arena.bg, arena.surface]) {
        expect(getContrastRatio(bg, focus)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

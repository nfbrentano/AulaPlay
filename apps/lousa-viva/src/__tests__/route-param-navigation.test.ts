// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement, type ReactElement } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const mocks = vi.hoisted(() => ({
  pathname: "/",
  rooms: {} as Record<string, unknown>,
  subscribedPins: [] as string[],
}));

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => mocks.pathname,
    useSearchParams: () => new URLSearchParams(),
  };
});

vi.mock("@/lib/live-room-firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/live-room-firestore")>()),
  subscribeToLiveRoom: (pin: string, onNext: (room: unknown) => void) => {
    mocks.subscribedPins.push(pin);
    onNext(mocks.rooms[pin] ?? null);
    return () => {};
  },
  subscribeToSinglePlayer: (
    _pin: string,
    _playerId: string,
    onNext: (player: unknown) => void,
  ) => {
    onNext(null);
    return () => {};
  },
}));

import { LobbyClient } from "@/components/LobbyClient";
import { PlayRouteClient } from "@/components/PlayRouteClient";
import { ResultsClient } from "@/components/ResultsClient";
import { StudentControllerClient } from "@/components/StudentControllerClient";
import { buildGameSessionSummary, createInitialMatchState } from "@/lib/game-engine";
import { saveMatchState, saveMatchSummary } from "@/lib/match-storage";

const SESSION_ID = "sess_real_1";
const PIN = "482910";
const LESSON = "Fotossíntese na escola";
const LOBBY_ERROR = "Aula não encontrada";
const PIN_ERROR = "Esse PIN não vale";
const ROOM_ERROR = "Confira os 6 números";

const session: PublicGameSession = {
  sessionId: SESSION_ID,
  source: "demo",
  createdAt: "2026-12-24T12:00:00.000Z",
  expiresAt: "2026-12-24T16:00:00.000Z",
  gameDeck: {
    deckId: "deck_1",
    lessonId: "lesson_1",
    contentHash: "hash_1",
    title: LESSON,
    metadata: {
      subject: "Ciências",
      grade: "7º Ano",
      bnccCodes: [],
      extractionMode: "deterministic",
    },
    createdAt: "2026-12-24T12:00:00.000Z",
    questions: [
      {
        id: "q1",
        type: "multiple_choice",
        prompt: "Qual gás é absorvido?",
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

const screens = {
  lobby: () =>
    createElement(LobbyClient, { sessionId: "session", initialSession: null }),
  play: () =>
    createElement(PlayRouteClient, {
      sessionId: "session",
      initialSession: null,
    }),
  results: () =>
    createElement(ResultsClient, {
      sessionId: "session",
      initialSummary: null,
      initialSession: null,
    }),
  student: () => createElement(StudentControllerClient, { pin: "000000" }),
};

let root: Root | null = null;
let container: HTMLElement;
const fetchMock = vi.fn<typeof fetch>(
  async () => new Response(null, { status: 404 }),
);
const sessionRequests = () =>
  fetchMock.mock.calls.filter(([url]) => String(url).includes("/api/sessions"));

/** Every distinct text the screen showed, including states shown only briefly. */
let shownTexts: string[];
let observer: MutationObserver;

async function render(element: ReactElement) {
  await act(async () => {
    root ??= createRoot(container);
    root.render(element);
  });
  shownTexts.push(container.textContent ?? "");
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  mocks.subscribedPins = [];
  mocks.rooms = {
    [PIN]: {
      pin: PIN,
      title: LESSON,
      phase: "LOBBY",
      pacingMode: "live_sync",
      dynamic: "quiz_classic",
      locale: "pt-BR",
      allowCustomName: false,
      questionsPublic: [],
      currentQuestion: null,
      rankings: [],
      cryptoConfig: null,
    },
  };
  const match = createInitialMatchState(session);
  saveMatchState(match);
  saveMatchSummary(buildGameSessionSummary(match));

  container = document.createElement("div");
  document.body.appendChild(container);
  shownTexts = [];
  observer = new MutationObserver(() =>
    shownTexts.push(container.textContent ?? ""),
  );
  observer.observe(container, {
    childList: true,
    subtree: true,
    characterData: true,
  });
});

afterEach(async () => {
  observer.disconnect();
  await act(async () => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
});

describe("navegação interna: o endereço do navegador ainda é o da tela anterior", () => {
  it("lousa -> lobby abre a aula sem mostrar erro", async () => {
    window.history.replaceState(null, "", `/play/${SESSION_ID}`);
    mocks.pathname = `/lobby/${SESSION_ID}`;
    await render(screens.lobby());

    expect(container.textContent).toContain(LESSON);
    expect(shownTexts.join()).not.toContain(LOBBY_ERROR);
    expect(sessionRequests()).toEqual([]);
  });

  it("/j -> /j/PIN abre a sala sem mostrar código inválido", async () => {
    window.history.replaceState(null, "", "/j");
    mocks.pathname = `/j/${PIN}`;
    await render(screens.student());

    expect(container.textContent).toContain(PIN);
    expect(container.querySelector("form")).not.toBeNull();
    expect(shownTexts.join()).not.toContain(PIN_ERROR);
    expect(new Set(mocks.subscribedPins)).toEqual(new Set([PIN]));
  });

  it("lobby -> lousa e lousa -> resultados usam o id do destino", async () => {
    window.history.replaceState(null, "", `/lobby/${SESSION_ID}`);
    mocks.pathname = `/play/${SESSION_ID}`;
    await render(screens.play());
    expect(container.textContent).toContain("Qual gás é absorvido?");

    mocks.pathname = `/results/${SESSION_ID}`;
    await render(screens.results());
    expect(container.textContent).toContain(LESSON);
    expect(shownTexts.join()).not.toMatch(/não encontrad|não carregada/);
  });
});

describe("página fixa gerada com o id provisório", () => {
  it.each([
    ["lobby", "/lobby/session", `/lobby/${SESSION_ID}`, LESSON],
    ["play", "/play/session", `/play/${SESSION_ID}`, "Qual gás é absorvido?"],
    ["results", "/results/session", `/results/${SESSION_ID}`, LESSON],
    ["student", "/j/000000", `/j/${PIN}`, PIN],
  ] as const)(
    "%s hidrata sem diferença e carrega o id real",
    async (screen, shellPath, realPath, expected) => {
      mocks.pathname = shellPath;
      vi.stubGlobal("window", undefined);
      const html = renderToString(screens[screen]());
      vi.unstubAllGlobals();
      vi.stubGlobal("fetch", fetchMock);
      container.innerHTML = html;

      window.history.replaceState(null, "", realPath);
      mocks.pathname = realPath;
      const recoverableErrors: unknown[] = [];
      await act(async () => {
        root = hydrateRoot(container, screens[screen](), {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });

      expect(recoverableErrors).toEqual([]);
      expect(container.textContent).toContain(expected);
      expect(shownTexts.join()).not.toMatch(
        /não encontrad|não carregada|inválido/,
      );
      expect(sessionRequests()).toEqual([]);
    },
  );
});

describe("estado de erro", () => {
  it("lobby: o erro de um id some quando o id muda para um válido", async () => {
    mocks.pathname = "/lobby/sess_inexistente";
    await render(screens.lobby());
    expect(container.textContent).toContain(LOBBY_ERROR);

    mocks.pathname = `/lobby/${SESSION_ID}`;
    await render(screens.lobby());
    expect(container.textContent).toContain(LESSON);
    expect(container.textContent).not.toContain(LOBBY_ERROR);
  });

  it("aluno: PIN sem sala mostra o erro, e o erro some com um PIN válido", async () => {
    mocks.pathname = "/j/111111";
    await render(screens.student());
    expect(container.textContent).toContain(ROOM_ERROR);

    mocks.pathname = `/j/${PIN}`;
    await render(screens.student());
    expect(container.querySelector("form")).not.toBeNull();
    expect(container.textContent).not.toContain(ROOM_ERROR);
  });

  it("aluno: PIN malformado mostra código inválido e não busca sala", async () => {
    mocks.pathname = "/j/12ab";
    await render(screens.student());
    expect(container.textContent).toContain(PIN_ERROR);
    expect(mocks.subscribedPins).toEqual([]);
  });
});

// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/LocaleProvider";
import { SavedDecksOrganizer } from "@/components/SavedDecksOrganizer";
import { createEmptyTeacherPreferences } from "@lousa-viva/contracts";
import { listTeacherDecksPage, type SavedTeacherDeck } from "@/lib/teacher-firestore";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const server = vi.hoisted(() => ({ total: 0, limits: [] as number[] }));

vi.mock("@/lib/firebase-client", () => ({
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
  getFirebaseAuth: () => ({ currentUser: null }),
  assertListReachedServer: () => {},
}));

// Answers like firestore.rules: lists above 50 documents are refused.
vi.mock("firebase/firestore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/firestore")>()),
  collection: () => ({}),
  orderBy: () => ({}),
  startAfter: (cursor: { index: number }) => ({ after: cursor.index }),
  limit: (size: number) => ({ size }),
  query: (_ref: unknown, ...parts: object[]) => Object.assign({}, ...parts),
  getDocs: async ({ size, after = -1 }: { size: number; after?: number }) => {
    server.limits.push(size);
    if (size > 50) throw new Error("permission-denied");
    const count = Math.max(0, Math.min(size, server.total - after - 1));
    return {
      docs: Array.from({ length: count }, (_, i) => ({
        index: after + 1 + i,
        id: `deck-${after + 1 + i}`,
        data: () => ({}),
      })),
    };
  },
}));

describe("listTeacherDecksPage", () => {
  beforeEach(() => {
    server.limits.length = 0;
  });

  it.each([
    [0, [false]],
    [3, [false]],
    [49, [false]],
    [50, [true, false]],
    [55, [true, false]],
  ])("with %i decks stays within the rules limit and ends the paging", async (total, more) => {
    server.total = total;
    const seen: boolean[] = [];
    let last = -1;
    let cursor: Awaited<ReturnType<typeof listTeacherDecksPage>>["lastDoc"] = null;
    do {
      const page = await listTeacherDecksPage("prof", { pageSize: 50, cursor });
      seen.push(page.hasMore);
      cursor = page.lastDoc;
      last = (cursor as unknown as { index: number } | null)?.index ?? last;
      if (!page.hasMore) break;
    } while (cursor);
    expect(seen).toEqual(more);
    expect(last).toBe(total - 1);
    expect(Math.max(...server.limits)).toBeLessThanOrEqual(50);
  });
});

describe("saved decks search", () => {
  let container: HTMLDivElement;
  let root: Root;
  const onLoadMoreDecks = vi.fn();
  const deck = {
    deckId: "d1",
    title: "Aula 01",
    subject: null,
    grade: null,
    questionCount: 1,
    source: "manual_import",
    gameDeck: { questions: [] },
    updatedAtIso: "2027-01-01T00:00:00.000Z",
  } as unknown as SavedTeacherDeck;

  async function searchMissing(hasMoreDecks: boolean) {
    await act(async () =>
      root.render(
        createElement(
          LocaleProvider,
          null,
          createElement(SavedDecksOrganizer, {
            decks: [deck],
            loadingDecks: false,
            isLoading: false,
            hasMoreDecks,
            onLoadMoreDecks,
            preferences: createEmptyTeacherPreferences(),
            preferencesError: null,
            onSetPreferencesError: vi.fn(),
            onApplyPreferences: vi.fn(),
            onReopenDeck: vi.fn(),
            onDeleteDeck: vi.fn(),
          }),
        ),
      ),
    );
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "aula 55");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  const loadMore = () =>
    [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Carregar mais baralhos"),
    );

  beforeEach(() => {
    onLoadMoreDecks.mockClear();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("CA03: offers to load the rest instead of saying the deck does not exist", async () => {
    await searchMissing(true);
    expect(container.textContent).toContain("Nenhum dos baralhos já carregados");
    await act(async () => loadMore()!.click());
    expect(onLoadMoreDecks).toHaveBeenCalledOnce();
  });

  it("CA04: says it was not found once everything is loaded", async () => {
    await searchMissing(false);
    expect(container.textContent).toContain("Nenhum baralho encontrado");
    expect(loadMore()).toBeUndefined();
  });
});

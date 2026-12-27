import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  MAX_TEACHER_FAVORITES,
  MAX_TEACHER_FOLDERS,
  TeacherPreferencesSchema,
  createEmptyTeacherPreferences,
  type GameDeck,
} from "@lousa-viva/contracts";
import { SavedDecksOrganizer } from "@/components/SavedDecksOrganizer";
import type { SavedTeacherDeck } from "@/lib/teacher-firestore";
import {
  commitPreferencesOptimistically,
  createFolder,
  deleteFolder,
  moveDeckToFolder,
  normalizeTeacherPreferences,
  partitionDecksByPreferences,
  pruneDeletedDeckFromPreferences,
  removeDeckFromFolder,
  renameFolder,
  resolveDeckDropAction,
  toggleFavoriteDeck,
} from "@/lib/teacher-preferences";

(globalThis as { React?: typeof React }).React = React;

function makeSavedDeck(deckId: string, title: string): SavedTeacherDeck {
  const gameDeck: GameDeck = {
    deckId,
    lessonId: `lsn_${deckId}`,
    contentHash: `hash_${deckId}`,
    title,
    metadata: {
      subject: "Português",
      grade: "7º Ano",
      bnccCodes: ["EF07LP01"],
      extractionMode: "deterministic",
    },
    createdAt: "2026-12-22T10:00:00.000Z",
    questions: [
      {
        id: "q1",
        type: "multiple_choice",
        prompt: "Pergunta exemplo?",
        options: [
          { id: "A", text: "Opção A" },
          { id: "B", text: "Opção B" },
        ],
        correctOptionId: "A",
        timeLimitSeconds: 30,
        points: 100,
        confidence: "high",
      },
    ],
  };

  return {
    deckId,
    title,
    subject: "Português",
    grade: "7º Ano",
    questionCount: 4,
    source: "manual_import",
    gameDeck,
    updatedAtIso: "2026-12-22T10:00:00.000Z",
  };
}

describe("Teacher Favorites & Folders (SDD 2026-12-22)", () => {
  it("CT01: toggles favorites, partitions pinned section and returns unstarred decks to general list", () => {
    const decks = [
      makeSavedDeck("deck_1", "Aula 1 — Verbos"),
      makeSavedDeck("deck_2", "Aula 2 — Substantivos"),
      makeSavedDeck("deck_3", "Aula 3 — Adjetivos"),
    ];

    let prefs = createEmptyTeacherPreferences();
    for (const id of ["deck_1", "deck_2", "deck_3"]) {
      const res = toggleFavoriteDeck(prefs, id);
      expect(res.ok).toBe(true);
      if (res.ok) prefs = res.next;
    }
    expect(prefs.favorites).toEqual(["deck_1", "deck_2", "deck_3"]);

    // Unstar deck_2 (CA02)
    const unstar = toggleFavoriteDeck(prefs, "deck_2");
    expect(unstar.ok).toBe(true);
    if (unstar.ok) {
      expect(unstar.isFavorite).toBe(false);
      prefs = unstar.next;
    }

    const partitioned = partitionDecksByPreferences(decks, prefs);
    expect(partitioned.favoriteDecks.map((d) => d.deckId)).toEqual([
      "deck_1",
      "deck_3",
    ]);
    expect(partitioned.generalDecks.map((d) => d.deckId)).toEqual(["deck_2"]);
  });

  it("CT02 & CT03: creates/renames folders, moves decks exclusively into folders while keeping favorites pinned", () => {
    const decks = [
      makeSavedDeck("deck_1", "Português — Crase"),
      makeSavedDeck("deck_2", "Revisão ENEM"),
      makeSavedDeck("deck_3", "Ortografia"),
    ];

    let prefs = createEmptyTeacherPreferences();
    const created = createFolder(prefs, "Português 7º Ano", "folder_pt7");
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    prefs = created.next;

    // Duplicate or empty names are rejected
    expect(createFolder(prefs, "   ").ok).toBe(false);
    expect(createFolder(prefs, "português 7º ano").ok).toBe(false);

    // Rename folder (CA03)
    const renamed = renameFolder(prefs, "folder_pt7", "Português 8º Ano");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    prefs = renamed.next;
    expect(prefs.folders[0]?.name).toBe("Português 8º Ano");

    // Star deck_1 AND move deck_1 into folder (D01 + CA04)
    const fav = toggleFavoriteDeck(prefs, "deck_1");
    expect(fav.ok).toBe(true);
    if (fav.ok) prefs = fav.next;
    prefs = moveDeckToFolder(prefs, "deck_1", "folder_pt7");
    prefs = moveDeckToFolder(prefs, "deck_2", "folder_pt7");

    const partitioned = partitionDecksByPreferences(decks, prefs);
    // Favorites stays pinned with deck_1
    expect(partitioned.favoriteDecks.map((d) => d.deckId)).toEqual(["deck_1"]);
    // Folder contains deck_1 and deck_2
    expect(
      partitioned.folderSections[0]?.decks.map((d) => d.deckId),
    ).toEqual(["deck_1", "deck_2"]);
    // General list only contains deck_3 (D01: moved decks leave general list)
    expect(partitioned.generalDecks.map((d) => d.deckId)).toEqual(["deck_3"]);

    // Remove deck_2 from folder -> returns to general list
    prefs = removeDeckFromFolder(prefs, "deck_2");
    const afterRemove = partitionDecksByPreferences(decks, prefs);
    expect(afterRemove.generalDecks.map((d) => d.deckId)).toEqual([
      "deck_2",
      "deck_3",
    ]);

    // Deleting a folder returns its remaining decks (deck_1 stays in Favorites)
    prefs = deleteFolder(prefs, "folder_pt7");
    expect(prefs.folders).toHaveLength(0);
    expect(prefs.favorites).toEqual(["deck_1"]);

    // Pruning a deleted deck removes it from both favorites and folders
    const reCreated = createFolder(prefs, "Temp", "folder_tmp");
    if (!reCreated.ok) return;
    prefs = moveDeckToFolder(reCreated.next, "deck_1", "folder_tmp");
    const pruned = pruneDeletedDeckFromPreferences(prefs, "deck_1");
    expect(pruned.changed).toBe(true);
    expect(pruned.next.favorites).toEqual([]);
    expect(pruned.next.folders[0]?.deckIds).toEqual([]);
  });

  it("D02 & normalization: enforces 50-favorite and 20-folder caps and sanitizes malformed Firestore data", () => {
    let prefs = createEmptyTeacherPreferences();
    for (let i = 0; i < MAX_TEACHER_FAVORITES; i++) {
      const res = toggleFavoriteDeck(prefs, `deck_${i}`);
      expect(res.ok).toBe(true);
      if (res.ok) prefs = res.next;
    }
    const overFav = toggleFavoriteDeck(prefs, "deck_overflow");
    expect(overFav.ok).toBe(false);

    for (let i = 0; i < MAX_TEACHER_FOLDERS; i++) {
      const res = createFolder(prefs, `Pasta ${i}`, `f_${i}`);
      expect(res.ok).toBe(true);
      if (res.ok) prefs = res.next;
    }
    const overFolder = createFolder(prefs, "Pasta Extra", "f_extra");
    expect(overFolder.ok).toBe(false);

    const parsed = TeacherPreferencesSchema.safeParse(prefs);
    expect(parsed.success).toBe(true);

    // Corrupted payload normalization (dedupes deckIds across folders, drops blanks, caps lists)
    const normalized = normalizeTeacherPreferences({
      favorites: ["d1", "", "d1", 123, "d2"],
      folders: [
        { id: "f1", name: "  Ciências  ", deckIds: ["d1", "d1", ""] },
        { id: "f1", name: "Duplicado", deckIds: ["d9"] },
        { id: "f2", name: "   ", deckIds: ["d3"] },
        { id: "f3", name: "História", deckIds: ["d1", "d4"] },
      ],
    });
    expect(normalized).toEqual({
      favorites: ["d1", "d2"],
      folders: [
        { id: "f1", name: "Ciências", deckIds: ["d1"] },
        { id: "f3", name: "História", deckIds: ["d4"] },
      ],
    });
  });

  it("CT05: applies optimistic update immediately and rolls back on Firestore error", async () => {
    const previous = createEmptyTeacherPreferences();
    const next = { favorites: ["deck_1"], folders: [] };
    const localStates: typeof previous[] = [];
    const errors: string[] = [];

    const ok = await commitPreferencesOptimistically({
      previous,
      next,
      applyLocal: (p) => localStates.push(p),
      persist: async () => {
        throw new Error("firestore/unavailable");
      },
      onError: (msg) => errors.push(msg),
      errorMessage: "Não foi possível salvar favorito. Alteração desfeita.",
    });

    expect(ok).toBe(false);
    expect(localStates).toEqual([next, previous]);
    expect(errors).toEqual([
      "Não foi possível salvar favorito. Alteração desfeita.",
    ]);

    // Stale error must not overwrite a newer mutation
    let current = previous;
    let currentSeq = 0;
    const seq1 = ++currentSeq;
    const olderPromise = commitPreferencesOptimistically({
      previous,
      next,
      applyLocal: (p) => {
        current = p;
      },
      persist: async () => {
        await new Promise((r) => setTimeout(r, 10));
        throw new Error("late error");
      },
      onError: vi.fn(),
      isLatestMutation: () => currentSeq === seq1,
    });
    const newerNext = { favorites: ["deck_1", "deck_2"], folders: [] };
    const seq2 = ++currentSeq;
    const newerPromise = commitPreferencesOptimistically({
      previous: next,
      next: newerNext,
      applyLocal: (p) => {
        current = p;
      },
      persist: async () => {},
      onError: vi.fn(),
      isLatestMutation: () => currentSeq === seq2,
    });

    await Promise.all([olderPromise, newerPromise]);
    expect(current).toEqual(newerNext);
  });

  it("CT04: verifies firestore.rules protects /teachers/{uid}/preferences/default with active owner isolation", () => {
    const rulesPath = resolve(process.cwd(), "../../firestore.rules");
    const rules = readFileSync(rulesPath, "utf8");

    expect(rules).toContain("match /preferences/{prefId}");
    expect(rules).toContain("isValidTeacherPreferences");
    expect(rules).toContain("prefId == 'default'");
    expect(rules).toContain(
      "allow get: if isOwner(uid) && isActiveTeacher() && prefId == 'default'",
    );
    expect(rules).toContain("data.favorites is list && data.favorites.size() <= 50");
    expect(rules).toContain("data.folders is list && data.folders.size() <= 20");
    expect(rules).toContain("request.resource.data.updatedAt == request.time");
  });

  it("UI Render: SavedDecksOrganizer renders Favorites, empty/populated Folders, and General list safely", () => {
    const decks = [
      makeSavedDeck("deck_1", "Baralho Favorito"),
      makeSavedDeck("deck_2", "Baralho na Pasta"),
      makeSavedDeck("deck_3", "Baralho Geral"),
    ];
    const html = renderToString(
      createElement(SavedDecksOrganizer, {
        decks,
        loadingDecks: false,
        isLoading: false,
        preferences: {
          favorites: ["deck_1"],
          folders: [
            { id: "f1", name: "Português 7º Ano", deckIds: ["deck_2"] },
            { id: "f2", name: "Pasta Vazia", deckIds: [] },
          ],
        },
        preferencesError: null,
        onSetPreferencesError: vi.fn(),
        onApplyPreferences: vi.fn(async () => true),
        onReopenDeck: vi.fn(),
        onDeleteDeck: vi.fn(),
      }),
    );

    expect(html).toContain("Favoritos");
    expect(html).toContain("Baralho Favorito");
    expect(html).toContain("Português 7º Ano");
    expect(html).toContain("Baralho na Pasta");
    expect(html).toContain("Pasta Vazia");
    expect(html).toContain("Pasta vazia");
    expect(html).toContain("Lista geral (1)");
    expect(html).toContain("Baralho Geral");
    expect(html).toContain("Nova pasta");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('draggable="true"');
  });

  it("resolveDeckDropAction cobre todos os destinos válidos e inválidos de arrastar e soltar", () => {
    const knownDeckIds = new Set(["d_general", "d_f1"]);
    const knownFolderIds = new Set(["f1", "f2"]);
    const folderIdByDeckId = new Map([["d_f1", "f1"]]);

    expect(
      resolveDeckDropAction({
        deckId: "d_general",
        targetFolderId: "f1",
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toEqual({ kind: "move", folderId: "f1" });

    expect(
      resolveDeckDropAction({
        deckId: "d_f1",
        targetFolderId: "f2",
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toEqual({ kind: "move", folderId: "f2" });

    expect(
      resolveDeckDropAction({
        deckId: "d_f1",
        targetFolderId: "f1",
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toBeNull();

    expect(
      resolveDeckDropAction({
        deckId: "d_f1",
        targetFolderId: null,
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toEqual({ kind: "remove" });

    expect(
      resolveDeckDropAction({
        deckId: "d_general",
        targetFolderId: null,
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toBeNull();

    expect(
      resolveDeckDropAction({
        deckId: "desconhecido",
        targetFolderId: "f1",
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toBeNull();

    expect(
      resolveDeckDropAction({
        deckId: "d_general",
        targetFolderId: "pasta_inexistente",
        knownDeckIds,
        folderIdByDeckId,
        knownFolderIds,
      }),
    ).toBeNull();
  });
});

import {
  MAX_FOLDER_NAME_LENGTH,
  MAX_TEACHER_FAVORITES,
  MAX_TEACHER_FOLDERS,
  createEmptyTeacherPreferences,
  type TeacherFolder,
  type TeacherPreferences,
} from "@lousa-viva/contracts";

export interface DeckIdentifiable {
  deckId: string;
}

export interface FolderSection<T extends DeckIdentifiable> {
  folder: TeacherFolder;
  decks: T[];
}

export interface PartitionedDecks<T extends DeckIdentifiable> {
  favoriteDecks: T[];
  folderSections: FolderSection<T>[];
  generalDecks: T[];
  favoriteSet: Set<string>;
  folderIdByDeckId: Map<string, string>;
}

export type PreferencesMutationResult<TExtra = object> =
  | ({ ok: true; next: TeacherPreferences } & TExtra)
  | { ok: false; error: string };

const MAX_ID_LENGTH = 80;

function sanitizeDeckId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, MAX_ID_LENGTH);
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeFolderName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
}

/**
 * Normalizes untrusted Firestore preference payloads so corrupted or legacy
 * values never crash the Launcher UI and limits remain strictly enforced.
 */
export function normalizeTeacherPreferences(raw: unknown): TeacherPreferences {
  if (!raw || typeof raw !== "object") {
    return createEmptyTeacherPreferences();
  }

  const record = raw as { favorites?: unknown; folders?: unknown };
  const favorites: string[] = [];
  const seenFavorites = new Set<string>();

  if (Array.isArray(record.favorites)) {
    for (const item of record.favorites) {
      if (favorites.length >= MAX_TEACHER_FAVORITES) break;
      const id = sanitizeDeckId(item);
      if (id && !seenFavorites.has(id)) {
        seenFavorites.add(id);
        favorites.push(id);
      }
    }
  }

  const folders: TeacherFolder[] = [];
  const seenFolderIds = new Set<string>();
  const assignedDeckIds = new Set<string>();

  if (Array.isArray(record.folders)) {
    for (const item of record.folders) {
      if (folders.length >= MAX_TEACHER_FOLDERS) break;
      if (!item || typeof item !== "object") continue;
      const candidate = item as {
        id?: unknown;
        name?: unknown;
        deckIds?: unknown;
        sessionIds?: unknown;
      };
      const id = sanitizeDeckId(candidate.id);
      const name = sanitizeFolderName(candidate.name);
      if (!id || !name || seenFolderIds.has(id)) continue;
      seenFolderIds.add(id);

      const rawIds = Array.isArray(candidate.deckIds)
        ? candidate.deckIds
        : Array.isArray(candidate.sessionIds)
          ? candidate.sessionIds
          : [];
      const deckIds: string[] = [];
      for (const rawDeckId of rawIds) {
        const deckId = sanitizeDeckId(rawDeckId);
        if (deckId && !assignedDeckIds.has(deckId)) {
          assignedDeckIds.add(deckId);
          deckIds.push(deckId);
        }
      }

      folders.push({ id, name, deckIds });
    }
  }

  return { favorites, folders };
}

/**
 * Toggles favorite status for a deck while enforcing the 50-favorite limit.
 */
export function toggleFavoriteDeck(
  prefs: TeacherPreferences,
  deckId: string,
): PreferencesMutationResult<{ isFavorite: boolean }> {
  const safeId = sanitizeDeckId(deckId);
  if (!safeId) {
    return { ok: false, error: "Identificador de baralho inválido." };
  }

  const exists = prefs.favorites.includes(safeId);
  if (exists) {
    return {
      ok: true,
      isFavorite: false,
      next: {
        ...prefs,
        favorites: prefs.favorites.filter((id) => id !== safeId),
      },
    };
  }

  if (prefs.favorites.length >= MAX_TEACHER_FAVORITES) {
    return {
      ok: false,
      error: `Limite máximo de ${MAX_TEACHER_FAVORITES} favoritos atingido.`,
    };
  }

  return {
    ok: true,
    isFavorite: true,
    next: {
      ...prefs,
      favorites: [...prefs.favorites, safeId],
    },
  };
}

/**
 * Creates a new collapsible folder, checking empty/duplicate names and the 20-folder limit.
 */
export function createFolder(
  prefs: TeacherPreferences,
  rawName: string,
  customId?: string,
): PreferencesMutationResult<{ folder: TeacherFolder }> {
  const name = sanitizeFolderName(rawName);
  if (!name) {
    return { ok: false, error: "Informe um nome para a pasta." };
  }

  if (prefs.folders.length >= MAX_TEACHER_FOLDERS) {
    return {
      ok: false,
      error: `Limite máximo de ${MAX_TEACHER_FOLDERS} pastas atingido.`,
    };
  }

  const normalizedLower = name.toLocaleLowerCase("pt-BR");
  if (
    prefs.folders.some(
      (folder) => folder.name.toLocaleLowerCase("pt-BR") === normalizedLower,
    )
  ) {
    return { ok: false, error: "Já existe uma pasta com esse nome." };
  }

  const id =
    sanitizeDeckId(customId) ??
    `folder_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const folder: TeacherFolder = { id, name, deckIds: [] };
  return {
    ok: true,
    folder,
    next: {
      ...prefs,
      folders: [...prefs.folders, folder],
    },
  };
}

/**
 * Renames an existing folder while rejecting blank or duplicate names.
 */
export function renameFolder(
  prefs: TeacherPreferences,
  folderId: string,
  rawName: string,
): PreferencesMutationResult {
  const name = sanitizeFolderName(rawName);
  if (!name) {
    return { ok: false, error: "O nome da pasta não pode ficar em branco." };
  }

  const target = prefs.folders.find((f) => f.id === folderId);
  if (!target) {
    return { ok: false, error: "Pasta não encontrada." };
  }

  const normalizedLower = name.toLocaleLowerCase("pt-BR");
  if (
    prefs.folders.some(
      (folder) =>
        folder.id !== folderId &&
        folder.name.toLocaleLowerCase("pt-BR") === normalizedLower,
    )
  ) {
    return { ok: false, error: "Já existe outra pasta com esse nome." };
  }

  return {
    ok: true,
    next: {
      ...prefs,
      folders: prefs.folders.map((folder) =>
        folder.id === folderId ? { ...folder, name } : folder,
      ),
    },
  };
}

/**
 * Deletes a folder; decks inside it return to the general unfoldered list.
 */
export function deleteFolder(
  prefs: TeacherPreferences,
  folderId: string,
): TeacherPreferences {
  return {
    ...prefs,
    folders: prefs.folders.filter((folder) => folder.id !== folderId),
  };
}

/**
 * Moves a deck into a target folder, removing it from any previous folder so
 * each deck belongs to at most one folder at a time.
 */
export function moveDeckToFolder(
  prefs: TeacherPreferences,
  deckId: string,
  targetFolderId: string,
): TeacherPreferences {
  const safeDeckId = sanitizeDeckId(deckId);
  if (!safeDeckId) return prefs;
  if (!prefs.folders.some((f) => f.id === targetFolderId)) return prefs;

  return {
    ...prefs,
    folders: prefs.folders.map((folder) => {
      const withoutDeck = folder.deckIds.filter((id) => id !== safeDeckId);
      if (folder.id !== targetFolderId) {
        return withoutDeck.length === folder.deckIds.length
          ? folder
          : { ...folder, deckIds: withoutDeck };
      }
      return {
        ...folder,
        deckIds: [...withoutDeck, safeDeckId],
      };
    }),
  };
}

/**
 * Removes a deck from whichever folder currently contains it.
 */
export function removeDeckFromFolder(
  prefs: TeacherPreferences,
  deckId: string,
): TeacherPreferences {
  const safeDeckId = sanitizeDeckId(deckId);
  if (!safeDeckId) return prefs;

  return {
    ...prefs,
    folders: prefs.folders.map((folder) =>
      folder.deckIds.includes(safeDeckId)
        ? {
            ...folder,
            deckIds: folder.deckIds.filter((id) => id !== safeDeckId),
          }
        : folder,
    ),
  };
}

/**
 * Cleans a deleted deck's ID from favorites and folders so quota slots are freed.
 */
export function pruneDeletedDeckFromPreferences(
  prefs: TeacherPreferences,
  deckId: string,
): { next: TeacherPreferences; changed: boolean } {
  const hasFav = prefs.favorites.includes(deckId);
  const hasInFolder = prefs.folders.some((f) => f.deckIds.includes(deckId));
  if (!hasFav && !hasInFolder) {
    return { next: prefs, changed: false };
  }

  return {
    changed: true,
    next: {
      favorites: prefs.favorites.filter((id) => id !== deckId),
      folders: prefs.folders.map((folder) =>
        folder.deckIds.includes(deckId)
          ? { ...folder, deckIds: folder.deckIds.filter((id) => id !== deckId) }
          : folder,
      ),
    },
  };
}

/**
 * Partitions decks into pinned favorites, folder sections, and the unfoldered
 * general list while preserving chronological deck order inside each section.
 */
export function partitionDecksByPreferences<T extends DeckIdentifiable>(
  decks: T[],
  prefs: TeacherPreferences,
): PartitionedDecks<T> {
  const favoriteSet = new Set(prefs.favorites);
  const deckById = new Map<string, T>();
  for (const deck of decks) {
    deckById.set(deck.deckId, deck);
  }

  const folderIdByDeckId = new Map<string, string>();
  const folderSections: FolderSection<T>[] = prefs.folders.map((folder) => {
    const folderDeckSet = new Set(folder.deckIds);
    for (const id of folder.deckIds) {
      if (!folderIdByDeckId.has(id)) {
        folderIdByDeckId.set(id, folder.id);
      }
    }
    const folderDecks = decks.filter((deck) => folderDeckSet.has(deck.deckId));
    return { folder, decks: folderDecks };
  });

  const favoriteDecks = decks.filter((deck) => favoriteSet.has(deck.deckId));

  // Decks inside a folder stay exclusively in that folder (and Favorites if starred).
  // Unfoldered favorites live in the pinned Favorites section and return here when unstarred.
  const generalDecks = decks.filter(
    (deck) => !folderIdByDeckId.has(deck.deckId) && !favoriteSet.has(deck.deckId),
  );

  return {
    favoriteDecks,
    folderSections,
    generalDecks,
    favoriteSet,
    folderIdByDeckId,
  };
}

/**
 * Applies a preferences update optimistically and rolls back to `previous`
 * if persistence fails (unless a newer mutation has already superseded it).
 */
export async function commitPreferencesOptimistically(options: {
  previous: TeacherPreferences;
  next: TeacherPreferences;
  applyLocal: (prefs: TeacherPreferences) => void;
  persist: (prefs: TeacherPreferences) => Promise<void>;
  onError: (message: string) => void;
  isLatestMutation?: () => boolean;
  errorMessage?: string;
}): Promise<boolean> {
  options.applyLocal(options.next);
  try {
    await options.persist(options.next);
    return true;
  } catch {
    if (!options.isLatestMutation || options.isLatestMutation()) {
      options.applyLocal(options.previous);
    }
    options.onError(
      options.errorMessage ??
        "Não foi possível salvar suas preferências. Alteração desfeita.",
    );
    return false;
  }
}

export type DeckDropAction =
  | { kind: "move"; folderId: string }
  | { kind: "remove" }
  | null;

/** Decides what happens when a dragged deck is dropped onto a folder or the general list. */
export function resolveDeckDropAction(params: {
  deckId: string;
  targetFolderId: string | null;
  knownDeckIds: ReadonlySet<string>;
  folderIdByDeckId: ReadonlyMap<string, string>;
  knownFolderIds: ReadonlySet<string>;
}): DeckDropAction {
  const {
    deckId,
    targetFolderId,
    knownDeckIds,
    folderIdByDeckId,
    knownFolderIds,
  } = params;
  if (!deckId || !knownDeckIds.has(deckId)) return null;
  const currentFolderId = folderIdByDeckId.get(deckId) ?? null;
  if (targetFolderId === null) {
    return currentFolderId ? { kind: "remove" } : null;
  }
  if (!knownFolderIds.has(targetFolderId)) return null;
  if (currentFolderId === targetFolderId) return null;
  return { kind: "move", folderId: targetFolderId };
}

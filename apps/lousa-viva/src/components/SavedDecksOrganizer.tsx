"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  MAX_FOLDER_NAME_LENGTH,
  MAX_TEACHER_FOLDERS,
  type TeacherFolder,
  type TeacherPreferences,
} from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import type { SavedTeacherDeck } from "@/lib/teacher-firestore";
import {
  createFolder,
  deleteFolder,
  moveDeckToFolder,
  partitionDecksByPreferences,
  removeDeckFromFolder,
  renameFolder,
  toggleFavoriteDeck,
} from "@/lib/teacher-preferences";

interface SavedDecksOrganizerProps {
  decks: SavedTeacherDeck[];
  loadingDecks: boolean;
  isLoading: boolean;
  preferences: TeacherPreferences;
  preferencesError: string | null;
  onSetPreferencesError: (message: string | null) => void;
  onApplyPreferences: (
    nextPreferences: TeacherPreferences,
    errorFallback: string,
  ) => Promise<boolean>;
  onReopenDeck: (saved: SavedTeacherDeck) => void;
  onDeleteDeck: (deckId: string) => void;
}

export function SavedDecksOrganizer({
  decks,
  loadingDecks,
  isLoading,
  preferences,
  preferencesError,
  onSetPreferencesError,
  onApplyPreferences,
  onReopenDeck,
  onDeleteDeck,
}: SavedDecksOrganizerProps) {
  const { t } = useLocale();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<
    Record<string, boolean>
  >({});
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");

  // Keyed by `${sectionPrefix}:${deckId}` so Favorites and Folder cards track menu state independently.
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [moveSubmenuOpen, setMoveSubmenuOpen] = useState(false);

  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLElement>(null);

  const partitioned = useMemo(
    () => partitionDecksByPreferences(decks, preferences),
    [decks, preferences],
  );

  useEffect(() => {
    if (creatingFolder) {
      newFolderInputRef.current?.focus();
    }
  }, [creatingFolder]);

  useEffect(() => {
    if (editingFolderId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingFolderId]);

  useEffect(() => {
    if (!openMenuKey) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-deck-menu-root]")) {
        return;
      }
      setOpenMenuKey(null);
      setMoveSubmenuOpen(false);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenuKey(null);
        setMoveSubmenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuKey]);

  function handleToggleFavorite(deckId: string) {
    const result = toggleFavoriteDeck(preferences, deckId);
    if (!result.ok) {
      onSetPreferencesError(result.error);
      return;
    }
    void onApplyPreferences(
      result.next,
      "Não foi possível salvar favorito. Alteração desfeita.",
    );
  }

  function handleCreateFolderSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = createFolder(preferences, newFolderName);
    if (!result.ok) {
      onSetPreferencesError(result.error);
      return;
    }
    setCreatingFolder(false);
    setNewFolderName("");
    void onApplyPreferences(
      result.next,
      "Não foi possível criar a pasta. Alteração desfeita.",
    );
  }

  function startRenamingFolder(folder: TeacherFolder) {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
    onSetPreferencesError(null);
  }

  function cancelRenamingFolder() {
    setEditingFolderId(null);
    setEditingFolderName("");
  }

  function commitFolderRename(folderId: string) {
    if (editingFolderId !== folderId) return;
    const currentFolder = preferences.folders.find((f) => f.id === folderId);
    if (!currentFolder) {
      cancelRenamingFolder();
      return;
    }
    const trimmed = editingFolderName.trim();
    if (trimmed === currentFolder.name) {
      cancelRenamingFolder();
      return;
    }
    const result = renameFolder(preferences, folderId, trimmed);
    if (!result.ok) {
      onSetPreferencesError(result.error);
      cancelRenamingFolder();
      return;
    }
    cancelRenamingFolder();
    void onApplyPreferences(
      result.next,
      "Não foi possível renomear a pasta. Alteração desfeita.",
    );
  }

  function handleRenameKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    folderId: string,
  ) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelRenamingFolder();
    } else if (event.key === "Enter") {
      event.preventDefault();
      commitFolderRename(folderId);
    }
  }

  function handleDeleteFolder(folderId: string) {
    const next = deleteFolder(preferences, folderId);
    if (editingFolderId === folderId) {
      cancelRenamingFolder();
    }
    void onApplyPreferences(
      next,
      "Não foi possível remover a pasta. Alteração desfeita.",
    );
  }

  function handleMoveToFolder(deckId: string, folderId: string) {
    setOpenMenuKey(null);
    setMoveSubmenuOpen(false);
    setCollapsedFolderIds((prev) => ({ ...prev, [folderId]: false }));
    const next = moveDeckToFolder(preferences, deckId, folderId);
    void onApplyPreferences(
      next,
      "Não foi possível mover o baralho para a pasta. Alteração desfeita.",
    );
  }

  function handleRemoveFromFolder(deckId: string) {
    setOpenMenuKey(null);
    setMoveSubmenuOpen(false);
    const next = removeDeckFromFolder(preferences, deckId);
    void onApplyPreferences(
      next,
      "Não foi possível remover o baralho da pasta. Alteração desfeita.",
    );
  }

  function toggleFolderCollapsed(folderId: string) {
    setCollapsedFolderIds((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  }

  function renderDeckCard(saved: SavedTeacherDeck, sectionKey: string) {
    const isFavorite = partitioned.favoriteSet.has(saved.deckId);
    const currentFolderId = partitioned.folderIdByDeckId.get(saved.deckId);
    const menuKey = `${sectionKey}:${saved.deckId}`;
    const isMenuOpen = openMenuKey === menuKey;

    return (
      <li
        key={menuKey}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <button
            type="button"
            disabled={isLoading}
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? formatMessage(t.decks.toggleFavoriteRemoveAria, {
                    title: saved.title,
                  })
                : formatMessage(t.decks.toggleFavoriteAddAria, {
                    title: saved.title,
                  })
            }
            onClick={() => handleToggleFavorite(saved.deckId)}
            className={`mt-0.5 shrink-0 rounded-lg p-1.5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 ${
              isFavorite
                ? "text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/50"
                : "text-slate-400 hover:bg-slate-200/70 hover:text-amber-500 dark:text-slate-500 dark:hover:bg-slate-700/70 dark:hover:text-amber-400"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill={isFavorite ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
              />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              {saved.title}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {formatMessage(t.decks.questionsMeta, {
                count: saved.questionCount,
              })}
              {saved.subject ? ` · ${saved.subject}` : ""}
              {saved.grade ? ` · ${saved.grade}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onReopenDeck(saved)}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
          >
            {t.decks.openInLobby}
          </button>
          <button
            type="button"
            disabled={isLoading}
            aria-label={formatMessage(t.decks.deleteDeckAria, {
              title: saved.title,
            })}
            onClick={() => onDeleteDeck(saved.deckId)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/50"
          >
            {t.decks.deleteBtn}
          </button>

          <div className="relative" data-deck-menu-root="true">
            <button
              type="button"
              disabled={isLoading}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              aria-label={formatMessage(t.decks.moreActionsAria, {
                title: saved.title,
              })}
              onClick={() => {
                if (isMenuOpen) {
                  setOpenMenuKey(null);
                  setMoveSubmenuOpen(false);
                } else {
                  setOpenMenuKey(menuKey);
                  setMoveSubmenuOpen(false);
                }
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-4 w-4"
              >
                <path d="M10 3a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM10 8.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM11.5 15.5a1.5 1.5 0 10-3 0 1.5 1.5 0 003 0z" />
              </svg>
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                aria-label={formatMessage(t.decks.menuAria, {
                  title: saved.title,
                })}
                className="absolute right-0 z-20 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={moveSubmenuOpen}
                  onClick={() => setMoveSubmenuOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <span>{t.decks.moveToFolder}</span>
                  <span className="text-[11px] text-slate-400">
                    {moveSubmenuOpen ? "▾" : "▸"}
                  </span>
                </button>

                {moveSubmenuOpen && (
                  <div className="mt-1 space-y-0.5 border-l-2 border-indigo-200 pl-2 dark:border-indigo-800">
                    {preferences.folders.length === 0 ? (
                      <p className="px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {t.decks.noFoldersYet}
                      </p>
                    ) : (
                      preferences.folders.map((folder) => {
                        const isCurrent = currentFolderId === folder.id;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            role="menuitem"
                            disabled={isCurrent}
                            onClick={() =>
                              handleMoveToFolder(saved.deckId, folder.id)
                            }
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 disabled:cursor-default disabled:opacity-50 dark:text-slate-200 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200"
                          >
                            <span className="truncate">{folder.name}</span>
                            {isCurrent && (
                              <span className="ml-2 shrink-0 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                                {t.decks.currentFolderTag}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {currentFolderId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleRemoveFromFolder(saved.deckId)}
                    className="mt-0.5 flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {t.decks.removeFromFolder}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </li>
    );
  }

  const hasFavorites = partitioned.favoriteDecks.length > 0;
  const hasFolders = partitioned.folderSections.length > 0;
  const folderLimitReached = preferences.folders.length >= MAX_TEACHER_FOLDERS;

  return (
    <section
      ref={containerRef}
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {t.decks.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {t.decks.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {decks.length}
          </span>
          <button
            type="button"
            disabled={isLoading || folderLimitReached}
            onClick={() => {
              onSetPreferencesError(null);
              setCreatingFolder((prev) => !prev);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
          >
            {t.decks.newFolderBtn}
          </button>
        </div>
      </div>

      {creatingFolder && (
        <form
          onSubmit={handleCreateFolderSubmit}
          className="mt-3 flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 sm:flex-row sm:items-center dark:border-indigo-900 dark:bg-indigo-950/30"
        >
          <label htmlFor="new-folder-name" className="sr-only">
            {t.decks.createFolderAria}
          </label>
          <input
            ref={newFolderInputRef}
            id="new-folder-name"
            type="text"
            value={newFolderName}
            maxLength={MAX_FOLDER_NAME_LENGTH}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreatingFolder(false);
                setNewFolderName("");
              }
            }}
            placeholder={t.decks.createFolderPlaceholder}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              {t.decks.createBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName("");
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}

      {preferencesError && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>{preferencesError}</span>
          <button
            type="button"
            onClick={() => onSetPreferencesError(null)}
            aria-label={t.decks.dismissPrefErrorAria}
            className="rounded px-1.5 py-0.5 text-[11px] font-bold hover:bg-amber-200/60 dark:hover:bg-amber-900/60"
          >
            ✕
          </button>
        </div>
      )}

      {loadingDecks ? (
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          {t.decks.loadingDecks}
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {hasFavorites && (
            <div aria-label={t.decks.favoritesAria}>
              <div className="mb-2 flex items-center gap-2">
                <span className="text-sm font-bold text-amber-700 dark:text-amber-300">
                  {t.decks.favoritesLabel}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                  {partitioned.favoriteDecks.length}
                </span>
              </div>
              <ul role="list" className="space-y-2.5">
                {partitioned.favoriteDecks.map((saved) =>
                  renderDeckCard(saved, "favorites"),
                )}
              </ul>
            </div>
          )}

          {hasFolders && (
            <div className="space-y-3" aria-label={t.decks.foldersAria}>
              {partitioned.folderSections.map(({ folder, decks: folderDecks }) => {
                const isCollapsed = Boolean(collapsedFolderIds[folder.id]);
                const isEditing = editingFolderId === folder.id;
                const panelId = `folder-panel-${folder.id}`;

                return (
                  <div
                    key={folder.id}
                    data-folder-id={folder.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          aria-controls={panelId}
                          aria-label={
                            isCollapsed
                              ? formatMessage(t.decks.expandFolderAria, {
                                  name: folder.name,
                                })
                              : formatMessage(t.decks.collapseFolderAria, {
                                  name: folder.name,
                                })
                          }
                          onClick={() => toggleFolderCollapsed(folder.id)}
                          className="rounded-md p-1 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <span aria-hidden="true" className="text-xs">
                            {isCollapsed ? "▸" : "▾"}
                          </span>
                        </button>

                        {isEditing ? (
                          <input
                            ref={renameInputRef}
                            type="text"
                            aria-label={t.decks.newFolderNameAria}
                            value={editingFolderName}
                            maxLength={MAX_FOLDER_NAME_LENGTH}
                            onChange={(e) =>
                              setEditingFolderName(e.target.value)
                            }
                            onBlur={() => commitFolderRename(folder.id)}
                            onKeyDown={(e) =>
                              handleRenameKeyDown(e, folder.id)
                            }
                            className="min-w-0 flex-1 rounded-lg border border-indigo-400 bg-white px-2.5 py-1 text-base sm:text-sm font-semibold text-slate-900 dark:border-indigo-600 dark:bg-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          <span
                            onDoubleClick={() => startRenamingFolder(folder)}
                            title={t.decks.renameDoubleClickHint}
                            className="cursor-text truncate text-sm font-bold text-slate-800 dark:text-slate-100"
                          >
                            {folder.name}
                          </span>
                        )}

                        <span className="shrink-0 rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {folderDecks.length}
                        </span>
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startRenamingFolder(folder)}
                            aria-label={formatMessage(t.decks.renameFolderAria, {
                              name: folder.name,
                            })}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            {t.decks.renameBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(folder.id)}
                            aria-label={formatMessage(t.decks.deleteFolderAria, {
                              name: folder.name,
                            })}
                            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/50"
                          >
                            {t.decks.deleteBtn}
                          </button>
                        </div>
                      )}
                    </div>

                    {!isCollapsed && (
                      <div id={panelId} className="mt-3">
                        {folderDecks.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                            {t.decks.emptyFolderHint}
                          </p>
                        ) : (
                          <ul role="list" className="space-y-2.5">
                            {folderDecks.map((saved) =>
                              renderDeckCard(saved, `folder:${folder.id}`),
                            )}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div>
            {(hasFavorites || hasFolders) && (
              <div className="mb-2 flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  {`${t.decks.ungroupedTitle} (${partitioned.generalDecks.length})`}
                </h3>
              </div>
            )}

            {partitioned.generalDecks.length > 0 ? (
              <ul role="list" className="space-y-2.5">
                {partitioned.generalDecks.map((saved) =>
                  renderDeckCard(saved, "general"),
                )}
              </ul>
            ) : (
              decks.length > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.decks.emptyDecks}
                </p>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}

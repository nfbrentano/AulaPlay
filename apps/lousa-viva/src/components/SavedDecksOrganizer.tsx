"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  MAX_FOLDER_NAME_LENGTH,
  MAX_TEACHER_FOLDERS,
  type TeacherFolder,
  type TeacherPreferences,
} from "@lousa-viva/contracts";
import { useLocale } from "@/components/LocaleProvider";
import {
  ChevronDownIcon,
  CloseIcon,
  ConfirmDialog,
  Field,
  GameButton,
  LoadingState,
  MoreVerticalIcon,
  StarIcon,
} from "@/components/ui";
import { formatMessage } from "@/lib/i18n";
import { filterSavedDecks } from "@/lib/subject-suggestions";
import type { SavedTeacherDeck } from "@/lib/teacher-firestore";
import {
  createFolder,
  deleteFolder,
  moveDeckToFolder,
  partitionDecksByPreferences,
  removeDeckFromFolder,
  renameFolder,
  resolveDeckDropAction,
  toggleFavoriteDeck,
} from "@/lib/teacher-preferences";

const DECK_DRAG_MIME = "application/x-aulaplay-deck-id";
const GENERAL_DROP_KEY = "__general__";

interface SavedDecksOrganizerProps {
  decks: SavedTeacherDeck[];
  loadingDecks: boolean;
  isLoading: boolean;
  hasMoreDecks?: boolean;
  loadingMoreDecks?: boolean;
  onLoadMoreDecks?: () => void;
  preferences: TeacherPreferences;
  preferencesError: string | null;
  onSetPreferencesError: (message: string | null) => void;
  onApplyPreferences: (
    nextPreferences: TeacherPreferences,
    errorFallback: string,
  ) => Promise<boolean>;
  onReopenDeck: (saved: SavedTeacherDeck) => void;
  onEditDeck?: (saved: SavedTeacherDeck) => void;
  onDuplicateDeck?: (saved: SavedTeacherDeck) => void;
  onDownloadDeck?: (saved: SavedTeacherDeck, format: "pptx" | "pdf") => void;
  onDeleteDeck: (deckId: string) => void;
  renderDeckExtra?: (saved: SavedTeacherDeck) => ReactNode;
}

export function SavedDecksOrganizer({
  decks,
  loadingDecks,
  isLoading,
  hasMoreDecks = false,
  loadingMoreDecks = false,
  onLoadMoreDecks,
  preferences,
  preferencesError,
  onSetPreferencesError,
  onApplyPreferences,
  onReopenDeck,
  onEditDeck,
  onDuplicateDeck,
  onDownloadDeck,
  onDeleteDeck,
  renderDeckExtra,
}: SavedDecksOrganizerProps) {
  const { t } = useLocale();
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "deck" | "folder";
    id: string;
    name: string;
  } | null>(null);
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
  const [draggingDeckId, setDraggingDeckId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const newFolderInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLElement>(null);

  const filteredDecks = useMemo(
    () => filterSavedDecks(decks, searchQuery),
    [decks, searchQuery],
  );
  const hasSearchQuery = searchQuery.trim().length > 0;
  const loadMoreControl = hasMoreDecks && onLoadMoreDecks && (
    <div className="flex justify-center pt-2">
      <GameButton
        variant="secondary"
        size="sm"
        loading={loadingMoreDecks}
        disabled={isLoading || loadingMoreDecks}
        onClick={onLoadMoreDecks}
      >
        {loadingMoreDecks ? t.decks.loadingMoreBtn : t.decks.loadMoreBtn}
      </GameButton>
    </div>
  );
  const partitioned = useMemo(
    () => partitionDecksByPreferences(filteredDecks, preferences),
    [filteredDecks, preferences],
  );
  const knownDeckIds = useMemo(
    () => new Set(decks.map((d) => d.deckId)),
    [decks],
  );
  const knownFolderIds = useMemo(
    () => new Set(preferences.folders.map((f) => f.id)),
    [preferences.folders],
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
      t.decks.errFavorite,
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
      t.decks.errCreateFolder,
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
      t.decks.errRenameFolder,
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

  function handleConfirmDelete() {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "deck") onDeleteDeck(pendingDelete.id);
    else handleDeleteFolder(pendingDelete.id);
    setPendingDelete(null);
  }

  function handleDeleteFolder(folderId: string) {
    const next = deleteFolder(preferences, folderId);
    if (editingFolderId === folderId) {
      cancelRenamingFolder();
    }
    void onApplyPreferences(
      next,
      t.decks.errDeleteFolder,
    );
  }

  function handleMoveToFolder(deckId: string, folderId: string) {
    setOpenMenuKey(null);
    setMoveSubmenuOpen(false);
    setCollapsedFolderIds((prev) => ({ ...prev, [folderId]: false }));
    const next = moveDeckToFolder(preferences, deckId, folderId);
    void onApplyPreferences(
      next,
      t.decks.errMove,
    );
  }

  function handleRemoveFromFolder(deckId: string) {
    setOpenMenuKey(null);
    setMoveSubmenuOpen(false);
    const next = removeDeckFromFolder(preferences, deckId);
    void onApplyPreferences(
      next,
      t.decks.errRemoveFromFolder,
    );
  }

  function toggleFolderCollapsed(folderId: string) {
    setCollapsedFolderIds((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  }

  function hasDeckDrag(event: DragEvent<HTMLElement>): boolean {
    if (draggingDeckId) return true;
    return Array.from(event.dataTransfer.types).includes(DECK_DRAG_MIME);
  }

  function clearDragState() {
    setDraggingDeckId(null);
    setDropTarget(null);
  }

  function handleDeckDragStart(
    event: DragEvent<HTMLLIElement>,
    deckId: string,
  ) {
    if (isLoading || !hasFolders) {
      event.preventDefault();
      return;
    }
    setOpenMenuKey(null);
    setMoveSubmenuOpen(false);
    setDraggingDeckId(deckId);
    event.dataTransfer.setData(DECK_DRAG_MIME, deckId);
    event.dataTransfer.setData("text/plain", deckId);
    event.dataTransfer.effectAllowed = "move";
  }

  function handleDropOnTarget(
    event: DragEvent<HTMLElement>,
    targetFolderId: string | null,
  ) {
    if (!hasDeckDrag(event)) return;
    event.preventDefault();
    const deckId =
      event.dataTransfer.getData(DECK_DRAG_MIME) || draggingDeckId || "";
    clearDragState();
    const action = resolveDeckDropAction({
      deckId,
      targetFolderId,
      knownDeckIds,
      folderIdByDeckId: partitioned.folderIdByDeckId,
      knownFolderIds,
    });
    if (!action) return;
    if (action.kind === "move") {
      handleMoveToFolder(deckId, action.folderId);
    } else {
      handleRemoveFromFolder(deckId);
    }
  }

  function handleDragLeaveZone(event: DragEvent<HTMLElement>) {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setDropTarget(null);
  }

  function renderDeckCard(saved: SavedTeacherDeck, sectionKey: string) {
    const isFavorite = partitioned.favoriteSet.has(saved.deckId);
    const currentFolderId = partitioned.folderIdByDeckId.get(saved.deckId);
    const menuKey = `${sectionKey}:${saved.deckId}`;
    const isMenuOpen = openMenuKey === menuKey;
    const canDrag = hasFolders && !isLoading;
    const isDragging = draggingDeckId === saved.deckId;

    return (
      <li
        key={menuKey}
        draggable={canDrag}
        onDragStart={(e) => handleDeckDragStart(e, saved.deckId)}
        onDragEnd={clearDragState}
        className={`flex flex-col sm:flex-row sm:items-center lg:flex-col lg:items-stretch justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition dark:border-slate-800 dark:bg-slate-800/50 ${
          canDrag ? "cursor-grab active:cursor-grabbing" : ""
        } ${isDragging ? "opacity-60" : ""}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <GameButton
            variant="icon"
            size="sm"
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
            className={
              isFavorite
                ? "text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/50"
                : "text-slate-400 hover:text-amber-500 dark:text-slate-500 dark:hover:text-amber-400"
            }
          >
            <StarIcon filled={isFavorite} />
          </GameButton>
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
          <GameButton
            variant="secondary"
            accent="indigo"
            size="sm"
            disabled={isLoading}
            onClick={() => onReopenDeck(saved)}
          >
            {t.decks.openInLobby}
          </GameButton>
          {renderDeckExtra?.(saved)}
          <GameButton
            variant="danger"
            size="sm"
            disabled={isLoading}
            aria-label={formatMessage(t.decks.deleteDeckAria, {
              title: saved.title,
            })}
            onClick={() =>
              setPendingDelete({
                kind: "deck",
                id: saved.deckId,
                name: saved.title,
              })
            }
          >
            {t.decks.deleteBtn}
          </GameButton>

          <div className="relative" data-deck-menu-root="true">
            <GameButton
              variant="icon"
              size="sm"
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
            >
              <MoreVerticalIcon />
            </GameButton>

            {isMenuOpen && (
              <div
                role="menu"
                aria-label={formatMessage(t.decks.menuAria, {
                  title: saved.title,
                })}
                className="absolute right-0 z-20 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                {onEditDeck && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuKey(null);
                      setMoveSubmenuOpen(false);
                      onEditDeck(saved);
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    {t.decks.editDeckBtn}
                  </button>
                )}
                {onDuplicateDeck && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuKey(null);
                      setMoveSubmenuOpen(false);
                      onDuplicateDeck(saved);
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    {t.decks.duplicateDeckBtn}
                  </button>
                )}
                {onDownloadDeck && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuKey(null);
                        setMoveSubmenuOpen(false);
                        onDownloadDeck(saved, "pptx");
                      }}
                      className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      {t.decks.exportPptxBtn}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuKey(null);
                        setMoveSubmenuOpen(false);
                        onDownloadDeck(saved, "pdf");
                      }}
                      className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      {t.decks.exportPdfBtn}
                    </button>
                  </>
                )}
                {(onEditDeck || onDuplicateDeck || onDownloadDeck) && (
                  <div
                    role="separator"
                    className="my-1 border-t border-slate-200 dark:border-slate-700"
                  />
                )}
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={moveSubmenuOpen}
                  onClick={() => setMoveSubmenuOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <span>{t.decks.moveToFolder}</span>
                  <ChevronDownIcon
                    className={`h-4 w-4 transition-transform ${moveSubmenuOpen ? "" : "-rotate-90"}`}
                  />
                </button>

                {moveSubmenuOpen && (
                  <div className="mt-1 space-y-0.5 border-l-2 border-indigo-200 pl-2 dark:border-indigo-800">
                    {preferences.folders.length === 0 ? (
                      <p className="px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400">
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
                              <span className="ml-2 shrink-0 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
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
          <GameButton
            variant="secondary"
            accent="indigo"
            size="sm"
            disabled={isLoading || folderLimitReached}
            onClick={() => {
              onSetPreferencesError(null);
              setCreatingFolder((prev) => !prev);
            }}
          >
            {t.decks.newFolderBtn}
          </GameButton>
        </div>
      </div>

      {decks.length > 0 && (
        <div className="mt-3">
          <Field label={t.decks.searchAria} labelHidden>
            {(control) => (
              <input
                {...control}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.decks.searchPlaceholder}
              />
            )}
          </Field>
        </div>
      )}

      {creatingFolder && (
        <form
          onSubmit={handleCreateFolderSubmit}
          className="mt-3 flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 sm:flex-row sm:items-center dark:border-indigo-900 dark:bg-indigo-950/30"
        >
          <Field
            label={t.decks.createFolderAria}
            labelHidden
            className="flex-1"
          >
            {(control) => (
              <input
                {...control}
                ref={newFolderInputRef}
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
              />
            )}
          </Field>
          <div className="flex items-center gap-2">
            <GameButton type="submit" variant="primary" size="sm">
              {t.decks.createBtn}
            </GameButton>
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreatingFolder(false);
                setNewFolderName("");
              }}
            >
              {t.common.cancel}
            </GameButton>
          </div>
        </form>
      )}

      {preferencesError && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <span>{preferencesError}</span>
          <GameButton
            variant="icon"
            size="sm"
            onClick={() => onSetPreferencesError(null)}
            aria-label={t.decks.dismissPrefErrorAria}
          >
            <CloseIcon />
          </GameButton>
        </div>
      )}

      {loadingDecks ? (
        <LoadingState layout="inline" label={t.decks.loadingDecks} />
      ) : hasSearchQuery && filteredDecks.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center dark:border-slate-700">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            {formatMessage(
              hasMoreDecks ? t.decks.searchEmptyPartial : t.decks.searchEmpty,
              { query: searchQuery.trim() },
            )}
          </p>
          {loadMoreControl}
          <GameButton
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setSearchQuery("")}
          >
            {t.decks.clearSearchBtn}
          </GameButton>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {hasFavorites && (
            <div role="group" aria-label={t.decks.favoritesAria}>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-700 dark:text-amber-300">
                  <StarIcon filled className="h-4 w-4" />
                  {t.decks.favoritesLabel}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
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
            <div role="group" className="space-y-3" aria-label={t.decks.foldersAria}>
              {partitioned.folderSections.map(({ folder, decks: folderDecks }) => {
                const isCollapsed = Boolean(collapsedFolderIds[folder.id]);
                const isEditing = editingFolderId === folder.id;
                const panelId = `folder-panel-${folder.id}`;
                const isDropActive = dropTarget === folder.id;

                return (
                  <div
                    key={folder.id}
                    data-folder-id={folder.id}
                    onDragOver={(e) => {
                      if (!hasDeckDrag(e) || isLoading) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dropTarget !== folder.id) setDropTarget(folder.id);
                    }}
                    onDragLeave={handleDragLeaveZone}
                    onDrop={(e) => handleDropOnTarget(e, folder.id)}
                    className={`rounded-xl border p-3 transition ${
                      isDropActive
                        ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/40 dark:border-indigo-400 dark:bg-indigo-950/40"
                        : "border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <GameButton
                          variant="ghost"
                          size="sm"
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
                          className="shrink-0"
                        >
                          <ChevronDownIcon
                    className={`h-4 w-4 transition-transform ${!isCollapsed ? "" : "-rotate-90"}`}
                  />
                        </GameButton>

                        {isEditing ? (
                          <Field
                            label={t.decks.newFolderNameAria}
                            labelHidden
                            className="min-w-0 flex-1"
                          >
                            {(control) => (
                              <input
                                {...control}
                                ref={renameInputRef}
                                type="text"
                                value={editingFolderName}
                                maxLength={MAX_FOLDER_NAME_LENGTH}
                                onChange={(e) =>
                                  setEditingFolderName(e.target.value)
                                }
                                onBlur={() => commitFolderRename(folder.id)}
                                onKeyDown={(e) =>
                                  handleRenameKeyDown(e, folder.id)
                                }
                              />
                            )}
                          </Field>
                        ) : (
                          <span
                            onDoubleClick={() => startRenamingFolder(folder)}
                            title={t.decks.renameDoubleClickHint}
                            className="cursor-text truncate text-sm font-bold text-slate-800 dark:text-slate-100"
                          >
                            {folder.name}
                          </span>
                        )}

                        <span className="shrink-0 rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {folderDecks.length}
                        </span>
                      </div>

                      {!isEditing && (
                        <div className="flex items-center gap-2">
                          <GameButton
                            variant="ghost"
                            size="sm"
                            onClick={() => startRenamingFolder(folder)}
                            aria-label={formatMessage(t.decks.renameFolderAria, {
                              name: folder.name,
                            })}
                          >
                            {t.decks.renameBtn}
                          </GameButton>
                          <GameButton
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setPendingDelete({
                                kind: "folder",
                                id: folder.id,
                                name: folder.name,
                              })
                            }
                            aria-label={formatMessage(t.decks.deleteFolderAria, {
                              name: folder.name,
                            })}
                          >
                            {t.decks.deleteBtn}
                          </GameButton>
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

          <div
            onDragOver={(e) => {
              if (
                !hasDeckDrag(e) ||
                isLoading ||
                !draggingDeckId ||
                !partitioned.folderIdByDeckId.has(draggingDeckId)
              ) {
                return;
              }
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dropTarget !== GENERAL_DROP_KEY) {
                setDropTarget(GENERAL_DROP_KEY);
              }
            }}
            onDragLeave={handleDragLeaveZone}
            onDrop={(e) => handleDropOnTarget(e, null)}
            className={`rounded-xl transition ${
              dropTarget === GENERAL_DROP_KEY
                ? "bg-indigo-50/70 p-2 ring-2 ring-indigo-500/40 dark:bg-indigo-950/40"
                : ""
            }`}
          >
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
          {loadMoreControl}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.kind === "folder"
            ? formatMessage(t.confirm.deleteFolderTitle, {
              name: pendingDelete.name,
            })
            : formatMessage(t.confirm.deleteDeckTitle, {
              title: pendingDelete?.name ?? "",
            })
        }
        confirmLabel={
          pendingDelete?.kind === "folder"
            ? t.confirm.deleteFolderAction
            : t.confirm.deleteDeckAction
        }
        cancelLabel={
          pendingDelete?.kind === "folder"
            ? t.confirm.keepFolder
            : t.confirm.keepDeck
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      >
        {pendingDelete?.kind === "folder"
            ? t.confirm.deleteFolderBody
            : t.confirm.deleteDeckBody}
      </ConfirmDialog>
    </section>
  );
}

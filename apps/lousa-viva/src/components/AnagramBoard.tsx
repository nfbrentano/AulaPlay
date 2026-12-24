"use client";

import { useEffect, useMemo } from "react";
import {
  type AnagramState,
  type TeamState,
  extractAnagramWords,
  normalizeAnagramCharForKey,
} from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { keyBelongsToFocusedControl } from "@/lib/focused-control";

interface AnagramBoardProps {
  anagram: AnagramState;
  teams: TeamState[];
  activeTeamId: string;
  isRevealed: boolean;
  paused: boolean;
  theme: "light" | "dark";
  onPickTile: (tileId: string) => void;
  onRemoveSlot: (slotIndex: number) => void;
  onClear: () => void;
  onHint: () => void;
  onCheck: () => void;
}

export function AnagramBoard({
  anagram,
  teams,
  activeTeamId,
  isRevealed,
  paused,
  theme,
  onPickTile,
  onRemoveSlot,
  onClear,
  onHint,
  onCheck,
}: AnagramBoardProps) {
  const { t } = useLocale();
  const isDark = theme === "dark";
  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) ?? teams[0],
    [teams, activeTeamId],
  );

  const lockedSet = useMemo(
    () => new Set(anagram.lockedSlotIndices),
    [anagram.lockedSlotIndices],
  );

  const tileById = useMemo(
    () => new Map(anagram.tiles.map((t) => [t.tileId, t])),
    [anagram.tiles],
  );

  const words = useMemo(
    () => extractAnagramWords(anagram.targetText),
    [anagram.targetText],
  );

  const wordGroups = useMemo(() => {
    const groups: Array<{ word: string; slots: number[] }> = [];
    let cursor = 0;
    for (const word of words) {
      const chars = Array.from(word);
      const slots: number[] = [];
      for (let i = 0; i < chars.length; i += 1) {
        if (cursor < anagram.tiles.length) {
          slots.push(cursor);
          cursor += 1;
        }
      }
      if (slots.length > 0) {
        groups.push({ word, slots });
      }
    }
    if (cursor < anagram.tiles.length) {
      const remaining: number[] = [];
      while (cursor < anagram.tiles.length) {
        remaining.push(cursor);
        cursor += 1;
      }
      groups.push({ word: "", slots: remaining });
    }
    return groups;
  }, [words, anagram.tiles.length]);

  const filledCount = anagram.placedTileIds.filter((id) => id !== "").length;
  const totalSlots = anagram.tiles.length;
  const allFilled = totalSlots > 0 && filledCount === totalSlots;
  const hasUnlockedFilled = anagram.placedTileIds.some(
    (id, idx) => id !== "" && !lockedSet.has(idx),
  );
  const canHint =
    anagram.hintAllowed && !isRevealed && !paused && filledCount < totalSlots;

  useEffect(() => {
    if (isRevealed || paused) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        for (let idx = anagram.placedTileIds.length - 1; idx >= 0; idx -= 1) {
          if (anagram.placedTileIds[idx] !== "" && !lockedSet.has(idx)) {
            onRemoveSlot(idx);
            break;
          }
        }
        return;
      }

      if (event.key === "Enter") {
        if (keyBelongsToFocusedControl(event)) return;
        if (allFilled) {
          event.preventDefault();
          onCheck();
        }
        return;
      }

      if (event.key.length === 1) {
        const upperKey = event.key.toUpperCase();
        const normalizedKey = normalizeAnagramCharForKey(event.key);
        if (!/^[A-Z0-9]$/.test(normalizedKey)) return;

        const exactMatch = anagram.tiles.find(
          (tile) => !tile.used && tile.char.toUpperCase() === upperKey,
        );
        const fallbackMatch =
          exactMatch ??
          anagram.tiles.find(
            (tile) =>
              !tile.used && normalizeAnagramCharForKey(tile.char) === normalizedKey,
          );

        if (fallbackMatch) {
          event.preventDefault();
          onPickTile(fallbackMatch.tileId);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isRevealed,
    paused,
    anagram.placedTileIds,
    anagram.tiles,
    lockedSet,
    allFilled,
    onRemoveSlot,
    onPickTile,
    onCheck,
  ]);

  return (
    <div
      className="flex flex-col items-center gap-5 w-full select-none"
      data-testid="anagram-board"
    >
      {/* Slots de resposta agrupados por palavra */}
      <div
        className={`w-full rounded-2xl border p-4 sm:p-5 flex flex-col items-center gap-3 ${
          anagram.lastAttemptWrong
            ? isDark
              ? "border-rose-500/70 bg-rose-950/30"
              : "border-rose-400 bg-rose-50/80"
            : isDark
              ? "border-slate-700 bg-slate-900/70"
              : "border-slate-200 bg-white/90 shadow-sm"
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          {wordGroups.map((group, groupIdx) => (
            <div
              key={`word-group-${groupIdx}`}
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {group.slots.map((slotIdx) => {
                const tileId = anagram.placedTileIds[slotIdx] ?? "";
                const tile = tileId ? tileById.get(tileId) : undefined;
                const isLocked = lockedSet.has(slotIdx);
                const slotChar = tile ? tile.char : "";

                if (isLocked) {
                  return (
                    <div
                      key={`slot-${slotIdx}`}
                      aria-label={formatMessage(t.boards.anagramLockedAria, {
                        pos: slotIdx + 1,
                        char: slotChar,
                      })}
                      className={`relative min-h-[48px] min-w-[44px] px-2.5 rounded-xl border-2 flex items-center justify-center font-black text-xl sm:text-2xl tracking-wide ${
                        isDark
                          ? "border-amber-400/80 bg-amber-950/60 text-amber-200"
                          : "border-amber-500 bg-amber-50 text-amber-900"
                      }`}
                    >
                      <span>{slotChar}</span>
                      <span
                        aria-hidden="true"
                        className="w-3.5 h-3.5 absolute -top-1.5 -right-1.5 rounded-full bg-warning text-on-warning flex items-center justify-center"
                      >
                        <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 fill-none stroke-current" strokeWidth={2.5}>
                          <rect x="4" y="11" width="16" height="9" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                      </span>
                    </div>
                  );
                }

                if (slotChar) {
                  return (
                    <button
                      key={`slot-${slotIdx}`}
                      type="button"
                      disabled={isRevealed || paused}
                      onClick={() => onRemoveSlot(slotIdx)}
                      aria-label={formatMessage(t.boards.anagramRemoveAria, {
                        char: slotChar,
                        pos: slotIdx + 1,
                      })}
                      className={`min-h-[48px] min-w-[44px] px-2.5 rounded-xl border-2 flex items-center justify-center font-black text-xl sm:text-2xl tracking-wide transition cursor-pointer disabled:cursor-default ${
                        isRevealed
                          ? isDark
                            ? "border-emerald-400 bg-emerald-950/60 text-emerald-200"
                            : "border-emerald-600 bg-emerald-50 text-emerald-900"
                          : isDark
                            ? "border-indigo-400 bg-indigo-950/70 text-white hover:border-rose-400 hover:bg-rose-950/50"
                            : "border-indigo-600 bg-indigo-50 text-indigo-950 hover:border-rose-500 hover:bg-rose-50"
                      }`}
                    >
                      {slotChar}
                    </button>
                  );
                }

                return (
                  <div
                    key={`slot-${slotIdx}`}
                    aria-label={formatMessage(t.boards.anagramEmptySlotAria, {
                      pos: slotIdx + 1,
                    })}
                    className={`min-h-[48px] min-w-[44px] px-2.5 rounded-xl border-2 border-dashed flex items-center justify-center font-bold text-lg ${
                      isDark
                        ? "border-slate-600 bg-slate-800/50 text-slate-500"
                        : "border-slate-300 bg-slate-50 text-slate-400"
                    }`}
                  >
                    _
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {anagram.lastAttemptWrong && !isRevealed && (
          <p
            role="alert"
            className={`text-sm font-bold px-3 py-1.5 rounded-lg ${
              isDark
                ? "bg-rose-900/70 text-rose-200"
                : "bg-rose-100 text-rose-800"
            }`}
          >
            {t.boards.anagramWrongOrder}
          </p>
        )}

        {isRevealed && (
          <div
            className={`text-sm sm:text-base font-extrabold px-3.5 py-1.5 rounded-xl ${
              isDark
                ? "bg-emerald-950/70 text-emerald-300 border border-emerald-500/50"
                : "bg-emerald-50 text-emerald-900 border border-emerald-300"
            }`}
          >
            {formatMessage(t.boards.anagramAnswerLabel, {
              answer: anagram.targetText,
            })}
          </div>
        )}
      </div>

      {/* Blocos embaralhados */}
      <div
        className="flex flex-wrap items-center justify-center gap-2.5 max-w-3xl"
        role="group"
        aria-label={t.boards.anagramTilesAria}
      >
        {anagram.tiles.map((tile) => (
          <button
            key={tile.tileId}
            type="button"
            disabled={tile.used || isRevealed || paused}
            onClick={() => onPickTile(tile.tileId)}
            aria-label={formatMessage(t.boards.anagramPickAria, {
              char: tile.char,
            })}
            className={`min-h-[48px] min-w-[48px] px-3 rounded-xl border-2 font-black text-xl sm:text-2xl transition flex items-center justify-center ${
              tile.used
                ? isDark
                  ? "border-slate-800 bg-slate-900/40 text-slate-700 cursor-default opacity-35"
                  : "border-slate-200 bg-slate-100 text-slate-400 cursor-default opacity-35"
                : isDark
                  ? "border-slate-600 bg-slate-800 text-white hover:border-indigo-400 hover:bg-indigo-900/60 active:scale-95 cursor-pointer shadow-sm"
                  : "border-slate-300 bg-white text-slate-900 hover:border-indigo-600 hover:bg-indigo-50 active:scale-95 cursor-pointer shadow-sm"
            }`}
          >
            {tile.char}
          </button>
        ))}
      </div>

      {/* Ações do tabuleiro */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onClear}
          disabled={!hasUnlockedFilled || isRevealed || paused}
          className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border font-bold text-sm transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isDark
              ? "border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
              : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2} aria-hidden="true">
            <path d="M20 20H7L3 16c-.6-.6-.6-1.5 0-2.1l9.9-9.9c.6-.6 1.5-.6 2.1 0l5 5c.6.6.6 1.5 0 2.1L11 20" />
          </svg>
          {t.boards.anagramClearBtn}
        </button>

        {anagram.hintAllowed && (
          <button
            type="button"
            onClick={onHint}
            disabled={!canHint}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border font-bold text-sm transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDark
                ? "border-amber-500/60 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60"
                : "border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2} aria-hidden="true">
              <path d="M9 18h6" />
              <path d="M10 22h4" />
              <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
            </svg>
            {formatMessage(t.boards.anagramHint, { count: anagram.hintsUsed })}
          </button>
        )}

        {allFilled && !isRevealed && (
          <button
            type="button"
            onClick={onCheck}
            disabled={paused}
            style={
              activeTeam
                ? { backgroundColor: activeTeam.color }
                : undefined
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-sm text-white shadow-sm transition hover:opacity-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2.5} aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            {t.boards.anagramCheckBtn}
          </button>
        )}
      </div>
    </div>
  );
}

"use client";

import { useMemo } from "react";
import {
  type TeamState,
  type UnjumbleState,
  tokenizeUnjumbleSentence,
} from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";

interface UnjumbleBoardProps {
  unjumble: UnjumbleState;
  teams: TeamState[];
  activeTeamId: string;
  isRevealed: boolean;
  paused: boolean;
  theme: "light" | "dark";
  onPickToken: (tokenId: string) => void;
  onRemoveToken: (slotIndex: number) => void;
  onClear: () => void;
  onHint: () => void;
  onCheck: () => void;
}

export function UnjumbleBoard({
  unjumble,
  teams,
  activeTeamId,
  isRevealed,
  paused,
  theme,
  onPickToken,
  onRemoveToken,
  onClear,
  onHint,
  onCheck,
}: UnjumbleBoardProps) {
  const { t } = useLocale();
  const isDark = theme === "dark";
  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) ?? teams[0],
    [teams, activeTeamId],
  );

  const lockedSet = useMemo(
    () => new Set(unjumble.lockedSlotIndices),
    [unjumble.lockedSlotIndices],
  );

  const tokenById = useMemo(
    () => new Map(unjumble.tokens.map((t) => [t.tokenId, t])),
    [unjumble.tokens],
  );

  const totalSlots = tokenizeUnjumbleSentence(unjumble.targetSentence).length;
  const filledCount = unjumble.placedTokenIds.length;
  const allFilled = totalSlots > 0 && filledCount === totalSlots;
  const hasUnlockedFilled = unjumble.placedTokenIds.some(
    (_, idx) => !lockedSet.has(idx),
  );
  const canHint =
    unjumble.hintAllowed && !isRevealed && !paused && filledCount < totalSlots;

  return (
    <div
      className="flex flex-col items-center gap-5 w-full select-none"
      data-testid="unjumble-board"
    >
      {/* Zona de montagem da frase */}
      <div
        className={`w-full rounded-2xl border p-4 sm:p-5 flex flex-col items-center gap-3 ${
          unjumble.lastError
            ? isDark
              ? "border-rose-500/70 bg-rose-950/30"
              : "border-rose-400 bg-rose-50/80"
            : isDark
              ? "border-slate-700 bg-slate-900/70"
              : "border-slate-200 bg-white/90 shadow-sm"
        }`}
      >
        <div
          className="flex flex-wrap items-center justify-center gap-2.5 min-h-[56px] w-full"
          aria-label={t.boards.unjumbleZoneAria}
        >
          {Array.from({ length: totalSlots }, (_, slotIdx) => {
            const tokenId = unjumble.placedTokenIds[slotIdx];
            const token = tokenId ? tokenById.get(tokenId) : undefined;
            const isLocked = lockedSet.has(slotIdx);

            if (token && isLocked) {
              return (
                <div
                  key={`unj-slot-${slotIdx}`}
                  aria-label={formatMessage(t.boards.unjumbleLockedAria, {
                    pos: slotIdx + 1,
                    word: token.text,
                  })}
                  className={`relative min-h-[48px] px-4 py-2 rounded-xl border-2 flex items-center justify-center font-black text-base sm:text-xl tracking-wide ${
                    isDark
                      ? "border-amber-400/80 bg-amber-950/60 text-amber-200"
                      : "border-amber-500 bg-amber-50 text-amber-900"
                  }`}
                >
                  <span>{token.text}</span>
                </div>
              );
            }

            if (token) {
              return (
                <button
                  key={`unj-slot-${slotIdx}`}
                  type="button"
                  disabled={isRevealed || paused}
                  onClick={() => onRemoveToken(slotIdx)}
                  aria-label={formatMessage(t.boards.unjumbleRemoveAria, {
                    word: token.text,
                    pos: slotIdx + 1,
                  })}
                  className={`arena-motion min-h-[48px] px-4 py-2 rounded-xl border-2 flex items-center justify-center font-black text-base sm:text-xl tracking-wide transition cursor-pointer disabled:cursor-default ${
                    isRevealed
                      ? isDark
                        ? "border-emerald-400 bg-emerald-950/60 text-emerald-200"
                        : "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : isDark
                        ? "border-indigo-400 bg-indigo-950/70 text-white hover:border-rose-400 hover:bg-rose-950/50"
                        : "border-indigo-600 bg-indigo-50 text-indigo-950 hover:border-rose-500 hover:bg-rose-50"
                  }`}
                >
                  {token.text}
                </button>
              );
            }

            return (
              <div
                key={`unj-slot-${slotIdx}`}
                aria-label={formatMessage(t.boards.unjumbleEmptyAria, {
                  pos: slotIdx + 1,
                })}
                className={`min-h-[48px] min-w-[76px] px-3 rounded-xl border-2 border-dashed flex items-center justify-center font-bold text-sm ${
                  isDark
                    ? "border-slate-600 bg-slate-800/40 text-slate-500"
                    : "border-slate-300 bg-slate-50 text-slate-400"
                }`}
              >
                {slotIdx + 1}
              </div>
            );
          })}
        </div>

        {unjumble.lastError && !isRevealed && (
          <p
            role="alert"
            className={`text-sm font-bold px-3.5 py-1.5 rounded-lg ${
              isDark
                ? "bg-rose-900/70 text-rose-200"
                : "bg-rose-100 text-rose-800"
            }`}
          >
            {t.boards.unjumbleWrongOrder}
          </p>
        )}

        {isRevealed && (
          <div
            className={`text-sm sm:text-base font-extrabold px-4 py-2 rounded-xl ${
              isDark
                ? "bg-emerald-950/70 text-emerald-300 border border-emerald-500/50"
                : "bg-emerald-50 text-emerald-900 border border-emerald-300"
            }`}
          >
            {formatMessage(t.boards.unjumbleCorrectSentence, {
              sentence: tokenizeUnjumbleSentence(
                unjumble.targetSentence,
              ).join(" "),
            })}
          </div>
        )}
      </div>

      {/* Banco de palavras embaralhadas */}
      <div
        className="flex flex-wrap items-center justify-center gap-2.5 max-w-4xl"
        role="group"
        aria-label={t.boards.unjumbleBankAria}
      >
        {unjumble.tokens.map((token) => (
          <button
            key={token.tokenId}
            type="button"
            disabled={token.used || isRevealed || paused}
            onClick={() => onPickToken(token.tokenId)}
            aria-label={formatMessage(t.boards.unjumblePickAria, {
              word: token.text,
            })}
            className={`arena-motion min-h-[48px] px-4 py-2 rounded-xl border-2 font-black text-base sm:text-xl tracking-wide transition flex items-center justify-center ${
              token.used
                ? isDark
                  ? "border-slate-800 bg-slate-900/40 text-slate-700 cursor-default opacity-35"
                  : "border-slate-200 bg-slate-100 text-slate-400 cursor-default opacity-35"
                : isDark
                  ? "border-slate-600 bg-slate-800 text-white hover:border-indigo-400 hover:bg-indigo-900/60 active:scale-95 cursor-pointer shadow-sm"
                  : "border-slate-300 bg-white text-slate-900 hover:border-indigo-600 hover:bg-indigo-50 active:scale-95 cursor-pointer shadow-sm"
            }`}
          >
            {token.text}
          </button>
        ))}
      </div>

      {/* Controles Limpar / Dica / Verificar */}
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
          {t.boards.anagramClear}
        </button>

        {unjumble.hintAllowed && (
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
            {formatMessage(t.boards.unjumbleHint, { count: unjumble.hintsUsed })}
          </button>
        )}

        {allFilled && !isRevealed && (
          <button
            type="button"
            onClick={onCheck}
            disabled={paused}
            style={
              activeTeam ? { backgroundColor: activeTeam.color } : undefined
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-sm text-white shadow-sm transition hover:opacity-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t.boards.unjumbleCheck}
          </button>
        )}
      </div>
    </div>
  );
}

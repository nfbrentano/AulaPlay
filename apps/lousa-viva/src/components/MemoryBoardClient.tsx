"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MemoryBoardState, MemoryCard } from "@/lib/game-engine";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";
import {
  CardsIcon,
  GameBoardGrid,
  GameFeedbackBanner,
  GameScoreBoard,
  GameStatusBar,
  TrophySparkIcon,
} from "@/components/game";
import { CloseIcon, GameButton, ZoomInIcon } from "@/components/ui";

interface MemoryBoardClientProps {
  board: MemoryBoardState;
  teams: Array<{
    id: string;
    name: string;
    color: string;
    score: number;
    correctCount: number;
  }>;
  phase: string;
  theme?: "light" | "dark";
  onFlip: (cardId: string) => void;
  onHideCards: () => void;
}

export interface MemoryGridConfig {
  columnsClass: string;
  mobileCols: number;
  tabletCols: number;
  desktopCols: number;
  hasLongTexts: boolean;
  isDenseLongBoard: boolean;
}

interface ZoomedMemoryCard {
  coordinate: string;
  faceLabel: string;
  text: string;
  isMatched: boolean;
}

/**
 * Computes responsive grid columns and density flags so boards with long
 * prompts remain completely visible on 16:9 whiteboards and 768px+ tablets.
 */
export function getMemoryGridConfig(
  cards: readonly MemoryCard[],
): MemoryGridConfig {
  let maxLength = 0;
  let longCount = 0;
  for (const card of cards) {
    const len = card.text.trim().length;
    if (len > maxLength) maxLength = len;
    if (len >= 80) longCount += 1;
  }

  const hasLongTexts = maxLength >= 80;
  const isDenseLongBoard =
    cards.length > 12 && (maxLength >= 80 || longCount >= 2);

  if (cards.length <= 8) {
    return {
      columnsClass: "grid-cols-2 sm:grid-cols-4",
      mobileCols: 2,
      tabletCols: 4,
      desktopCols: 4,
      hasLongTexts,
      isDenseLongBoard: false,
    };
  }

  if (cards.length <= 12) {
    return {
      columnsClass: hasLongTexts
        ? "grid-cols-2 sm:grid-cols-4"
        : "grid-cols-3 sm:grid-cols-4",
      mobileCols: hasLongTexts ? 2 : 3,
      tabletCols: 4,
      desktopCols: 4,
      hasLongTexts,
      isDenseLongBoard: false,
    };
  }

  if (isDenseLongBoard) {
    return {
      columnsClass: "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6",
      mobileCols: 2,
      tabletCols: 4,
      desktopCols: 6,
      hasLongTexts: true,
      isDenseLongBoard: true,
    };
  }

  return {
    columnsClass: "grid-cols-4",
    mobileCols: 4,
    tabletCols: 4,
    desktopCols: 4,
    hasLongTexts,
    isDenseLongBoard: false,
  };
}

/**
 * Derives a speakable minesweeper-style coordinate (e.g. "A1", "B3")
 * from card index and active grid column count.
 */
export function getMemoryCardCoordinate(
  index: number,
  columnCount: number,
): string {
  const safeCols = Math.max(1, columnCount);
  const rowIndex = Math.floor(index / safeCols);
  const colNumber = (index % safeCols) + 1;
  const rowLetter = String.fromCharCode(65 + (rowIndex % 26));
  const rowPrefix = rowIndex >= 26 ? String(Math.floor(rowIndex / 26)) : "";
  return `${rowPrefix}${rowLetter}${colNumber}`;
}

/**
 * Scales card text size by character length while keeping a >= 14px floor
 * on the classroom board and allowing natural multi-line wrapping.
 */
export function getMemoryCardTextSizeClass(text: string): string {
  const len = text.trim().length;
  if (len >= 160) {
    return "text-sm leading-snug";
  }
  if (len >= 80) {
    return "text-sm sm:text-[15px] leading-snug";
  }
  return "text-sm sm:text-base lg:text-lg leading-snug";
}

function CardFace({
  card,
  coordinate,
  isDark,
  onClick,
  onZoom,
  disabled,
}: {
  card: MemoryCard;
  coordinate: string;
  isDark: boolean;
  onClick: () => void;
  onZoom: () => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const isRevealed = card.isFlipped || card.isMatched;
  const isInteractable = !isRevealed && !disabled;
  const faceLabel =
    card.face === "question"
      ? t.boards.memoryQuestionLabel
      : t.boards.memoryAnswerLabel;
  const textSizeClass = getMemoryCardTextSizeClass(card.text);
  const isShortText = card.text.trim().length < 40;

  const ariaLabel = card.isMatched
    ? formatMessage(t.boards.memoryMatchedAria, {
        coord: coordinate,
        matched: t.boards.memoryMatchedTag,
        face: faceLabel,
        text: card.text,
      })
    : isRevealed
      ? formatMessage(t.boards.memoryRevealedAria, {
          coord: coordinate,
          face: faceLabel,
          text: card.text,
        })
      : formatMessage(t.boards.memoryFaceDownAria, { coord: coordinate });

  const coordBadgeClass = card.isMatched
    ? isDark
      ? "border-emerald-400/50 bg-emerald-900/90 text-emerald-50"
      : "border-emerald-400 bg-white text-emerald-950"
    : card.face === "question"
      ? isDark
        ? "border-indigo-400/50 bg-indigo-900/90 text-indigo-50"
        : "border-indigo-300 bg-white text-indigo-950"
      : isDark
        ? "border-amber-400/50 bg-amber-900/90 text-amber-50"
        : "border-amber-400 bg-white text-amber-950";

  return (
    <div className="relative h-full w-full">
      <button
        type="button"
        data-zoomable={isRevealed ? "true" : undefined}
        title={
          isInteractable
            ? t.boards.memoryFlipTitle
            : isRevealed
              ? t.boards.memoryZoomCardTitle
              : undefined
        }
        aria-label={ariaLabel}
        aria-pressed={isRevealed}
        aria-disabled={!isInteractable}
        onClick={() => {
          if (isInteractable) {
            onClick();
          } else if (isRevealed) {
            onZoom();
          }
        }}
        className={`memory-card-perspective group relative min-h-[92px] sm:min-h-[112px] h-full w-full rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
          isInteractable ? "cursor-pointer" : "cursor-default"
        } ${!isInteractable && !isRevealed ? "opacity-75" : ""}`}
      >
        <span
          className={`memory-card-inner${
            isRevealed ? " memory-card-flipped" : ""
          }${card.isMatched ? " memory-card-matched" : ""}`}
        >
          {/* Back of card (face-down) */}
          <span
            className={`memory-card-face memory-card-back flex flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 shadow-sm transition-colors ${
              isDark
                ? `border-slate-700 bg-slate-800 text-slate-100 ${
                    isInteractable
                      ? "group-hover:border-indigo-400 group-hover:bg-slate-700/80"
                      : ""
                  }`
                : `border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                    isInteractable
                      ? "group-hover:border-indigo-400 group-hover:bg-indigo-50 dark:group-hover:border-indigo-500"
                      : ""
                  }`
            }`}
            aria-hidden={isRevealed}
          >
            <span className="font-mono text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight tabular-nums leading-none">
              {coordinate}
            </span>
            <span className="inline-flex items-center gap-1">
              <CardsIcon
                className={`h-4 w-4 shrink-0 ${
                  isDark
                    ? "text-indigo-300"
                    : "text-indigo-700 dark:text-indigo-300"
                }`}
              />
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isDark
                    ? "text-slate-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {t.boards.memoryFlipTag}
              </span>
            </span>
          </span>

          {/* Front of card (face-up: question or answer) */}
          <span
            aria-hidden={!isRevealed}
            className={`memory-card-face memory-card-front flex flex-col justify-between rounded-xl border-2 p-2.5 sm:p-3 font-semibold shadow-sm ${
              isShortText ? "text-center" : "text-left"
            } ${
              card.isMatched
                ? isDark
                  ? "border-emerald-500 bg-emerald-950/80 text-emerald-100"
                  : "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/80 dark:text-emerald-100"
                : card.face === "question"
                  ? isDark
                    ? "border-indigo-400 bg-indigo-950/85 text-indigo-100"
                    : "border-indigo-600 bg-indigo-50 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/85 dark:text-indigo-100"
                  : isDark
                    ? "border-amber-400 bg-amber-950/85 text-amber-100"
                    : "border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-950/85 dark:text-amber-100"
            }`}
          >
            <span className="flex w-full items-start justify-between gap-1.5 pr-11">
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span
                  data-testid={`memory-coord-front-${coordinate}`}
                  className={`rounded-md border px-1.5 py-0.5 font-mono text-xs sm:text-sm font-black tracking-tight tabular-nums ${coordBadgeClass}`}
                >
                  {coordinate}
                </span>
                {card.isMatched ? (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                      isDark
                        ? "bg-emerald-400/20 text-emerald-200"
                        : "bg-emerald-700/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                    }`}
                  >
                    {t.boards.memoryMatchedTag}
                  </span>
                ) : (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      isDark ? "bg-white/15" : "bg-black/10 dark:bg-white/15"
                    }`}
                  >
                    {faceLabel}
                  </span>
                )}
              </span>
            </span>

            <span
              className={`my-auto w-full pt-1.5 whitespace-normal break-words ${textSizeClass}`}
            >
              {card.text}
            </span>
          </span>
        </span>
      </button>

      {isRevealed && (
        <button
          type="button"
          onClick={onZoom}
          aria-label={formatMessage(t.boards.memoryZoomCardAria, {
            coord: coordinate,
          })}
          title={t.boards.memoryZoomCardTitle}
          className={`absolute right-1.5 top-1.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-lg border shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 ${
            isDark
              ? "border-slate-500/80 bg-slate-900/90 text-slate-100 hover:bg-slate-800 hover:text-white"
              : "border-slate-300 bg-white/95 text-slate-800 hover:bg-indigo-50 hover:text-indigo-900"
          }`}
        >
          <ZoomInIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function MemoryBoardClient({
  board,
  teams,
  phase,
  theme = "light",
  onFlip,
  onHideCards,
}: MemoryBoardClientProps) {
  const { t, formatNumber } = useLocale();
  const isDark = theme === "dark";
  const zoomDialogRef = useRef<HTMLDialogElement>(null);
  const [zoomedCard, setZoomedCard] = useState<ZoomedMemoryCard | null>(null);

  const closeZoom = useCallback(() => setZoomedCard(null), []);
  useAccessibleDialog(zoomDialogRef, zoomedCard !== null, closeZoom);

  const onHideCardsRef = useRef(onHideCards);
  useEffect(() => {
    onHideCardsRef.current = onHideCards;
  }, [onHideCards]);

  // Schedule MEMORY_HIDE_CARDS after 1500ms when hidePending is true
  useEffect(() => {
    if (!board.hidePending) return;
    const timer = setTimeout(() => {
      onHideCardsRef.current();
    }, 1500);
    return () => clearTimeout(timer);
  }, [board.hidePending]);

  const gridConfig = useMemo(
    () => getMemoryGridConfig(board.cards),
    [board.cards],
  );

  // Start with desktopCols to preserve SSR/client hydration parity, then sync via matchMedia
  const [activeCols, setActiveCols] = useState<number>(gridConfig.desktopCols);

  useEffect(() => {
    setActiveCols(gridConfig.desktopCols);
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const lgQuery = window.matchMedia("(min-width: 1024px)");
    const smQuery = window.matchMedia("(min-width: 640px)");

    const syncCols = () => {
      if (lgQuery.matches) {
        setActiveCols(gridConfig.desktopCols);
      } else if (smQuery.matches) {
        setActiveCols(gridConfig.tabletCols);
      } else {
        setActiveCols(gridConfig.mobileCols);
      }
    };

    syncCols();
    lgQuery.addEventListener("change", syncCols);
    smQuery.addEventListener("change", syncCols);
    return () => {
      lgQuery.removeEventListener("change", syncCols);
      smQuery.removeEventListener("change", syncCols);
    };
  }, [gridConfig.desktopCols, gridConfig.tabletCols, gridConfig.mobileCols]);

  // Clear zoom dialog when board resets or match finishes
  const boardSignature = board.cards.map((c) => c.id).join(",");
  useEffect(() => {
    setZoomedCard(null);
  }, [boardSignature]);

  useEffect(() => {
    if (phase === "FINISHED") {
      setZoomedCard(null);
    }
  }, [phase]);

  const isFinished = phase === "FINISHED";
  const isBlocked = board.hidePending || isFinished;
  const matchedCount = board.matchedPairIds.length;
  const totalPairs = board.cards.length / 2;

  const activeTeamIndex =
    teams.length > 0 ? board.currentTeamIndex % teams.length : -1;
  const activeTeam = activeTeamIndex >= 0 ? teams[activeTeamIndex] : null;

  const turnLabel =
    activeTeam && !isFinished
      ? teams.length > 1
        ? formatMessage(t.boards.memoryTurnOf, { team: activeTeam.name })
        : formatMessage(t.boards.memoryCollectiveMode, {
            team: activeTeam.name,
          })
      : undefined;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-2.5 sm:gap-3 min-h-0">
      <GameStatusBar
        icon={<CardsIcon className="h-5 w-5" />}
        label={t.boards.memoryFoundLabel}
        value={`${matchedCount}/${totalPairs}`}
        turnLabel={turnLabel}
        turnColor={activeTeam?.color}
        statusBadge={
          board.hidePending
            ? { label: t.boards.memoryNotMatch, tone: "warning" }
            : null
        }
      />

      {teams.length > 1 && (
        <GameScoreBoard
          variant="chips"
          teams={teams.map((team, idx) => ({
            id: team.id,
            name: team.name,
            color: team.color,
            isActive: idx === activeTeamIndex && !isFinished,
            scoreText: `${team.correctCount} ${
              team.correctCount === 1
                ? t.boards.memoryPairSingular
                : t.boards.memoryPairPlural
            } · ${formatNumber(team.score)} ${t.common.pts}`,
          }))}
        />
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <GameBoardGrid
          columnsClass={gridConfig.columnsClass}
          maxWidth="full"
          fillHeight={!gridConfig.hasLongTexts}
          className={gridConfig.hasLongTexts ? "flex-1 content-stretch" : ""}
        >
          {board.cards.map((card, index) => {
            const coordinate = getMemoryCardCoordinate(index, activeCols);
            const faceLabel =
              card.face === "question"
                ? t.boards.memoryQuestionLabel
                : t.boards.memoryAnswerLabel;
            return (
              <CardFace
                key={card.id}
                card={card}
                coordinate={coordinate}
                isDark={isDark}
                disabled={isBlocked}
                onClick={() => onFlip(card.id)}
                onZoom={() =>
                  setZoomedCard({
                    coordinate,
                    faceLabel,
                    text: card.text,
                    isMatched: card.isMatched,
                  })
                }
              />
            );
          })}
        </GameBoardGrid>
      </div>

      {isFinished && (
        <GameFeedbackBanner
          tone="success"
          icon={<TrophySparkIcon className="h-5 w-5 shrink-0" />}
          title={t.boards.memoryAllMatched}
        />
      )}

      <dialog
        ref={zoomDialogRef}
        aria-labelledby="memory-zoom-card-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className={`memory-zoom-dialog m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border-2 p-5 sm:p-7 shadow-2xl ${
          isDark
            ? "border-slate-700 bg-slate-900 text-slate-50"
            : "border-slate-300 bg-white text-slate-900"
        }`}
      >
        {zoomedCard && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-base sm:text-lg font-black tracking-tight tabular-nums ${
                    isDark
                      ? "border-indigo-400/60 bg-indigo-950 text-indigo-100"
                      : "border-indigo-300 bg-indigo-50 text-indigo-950"
                  }`}
                >
                  {zoomedCard.coordinate}
                </span>
                <h2
                  id="memory-zoom-card-title"
                  className="text-base sm:text-lg font-extrabold"
                >
                  {formatMessage(t.boards.memoryZoomDialogTitle, {
                    coord: zoomedCard.coordinate,
                    face: zoomedCard.faceLabel,
                  })}
                </h2>
                {zoomedCard.isMatched && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide ${
                      isDark
                        ? "bg-emerald-400/20 text-emerald-200"
                        : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {t.boards.memoryZoomMatchedBadge}
                  </span>
                )}
              </div>
              <GameButton
                variant="secondary"
                size="sm"
                leftIcon={<CloseIcon />}
                onClick={closeZoom}
              >
                {t.boards.memoryZoomCloseEsc}
              </GameButton>
            </div>
            <p className="text-xl sm:text-2xl lg:text-3xl font-bold leading-relaxed whitespace-normal break-words">
              {zoomedCard.text}
            </p>
          </div>
        )}
      </dialog>
    </div>
  );
}

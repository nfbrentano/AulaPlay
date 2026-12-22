"use client";

import type { RefObject } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { GameButton } from "@/components/ui";
import type { ExitFlowMessages } from "@/lib/exit-flow-i18n";

interface ArenaDialogsProps {
  showImage: boolean;
  imageUrl?: string;
  showPauseOption: boolean;
  exitText: ExitFlowMessages;
  zoomDialogRef: RefObject<HTMLDialogElement | null>;
  endDialogRef: RefObject<HTMLDialogElement | null>;
  backToLobbyDialogRef: RefObject<HTMLDialogElement | null>;
  onCloseEndConfirm: () => void;
  onPauseInstead: () => void;
  onConfirmFinish: () => void;
  onCloseBackToLobby: () => void;
  onConfirmBackToLobby: () => void;
}

export function ArenaDialogs({
  showImage,
  imageUrl,
  showPauseOption,
  exitText,
  zoomDialogRef,
  endDialogRef,
  backToLobbyDialogRef,
  onCloseEndConfirm,
  onPauseInstead,
  onConfirmFinish,
  onCloseBackToLobby,
  onConfirmBackToLobby,
}: ArenaDialogsProps) {
  const { t } = useLocale();

  return (
    <>
      {showImage && (
        <dialog
          ref={zoomDialogRef}
          aria-labelledby="zoom-image-title"
          {...({ closedby: "any" } as Record<string, string>)}
          className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] sm:w-full max-w-5xl rounded-2xl border border-slate-300 bg-slate-950 p-3 sm:p-4 text-white shadow-2xl backdrop:bg-slate-950/80"
        >
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="zoom-image-title" className="text-sm font-bold">
              {t.arena.zoomDialogTitle}
            </h2>
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => zoomDialogRef.current?.close()}
            >
              {t.arena.zoomCloseEsc}
            </GameButton>
          </div>
          <div className="flex max-h-[78dvh] items-center justify-center overflow-hidden rounded-xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={t.arena.zoomExpandedAlt}
              className="max-h-[74dvh] w-auto max-w-full object-contain"
            />
          </div>
        </dialog>
      )}

      <dialog
        ref={endDialogRef}
        aria-labelledby="arena-end-match-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="missed-modal m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <h2
          id="arena-end-match-title"
          className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
        >
          {exitText.teacherEndConfirmTitle}
        </h2>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          {exitText.teacherEndConfirmBodyBoard}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <GameButton variant="secondary" onClick={onCloseEndConfirm}>
            {exitText.teacherEndCancelAction}
          </GameButton>
          {showPauseOption && (
            <GameButton
              variant="secondary"
              accent="amber"
              onClick={onPauseInstead}
            >
              {exitText.teacherPauseInsteadButton}
            </GameButton>
          )}
          <GameButton variant="danger" solidDanger onClick={onConfirmFinish}>
            {exitText.teacherEndConfirmAction}
          </GameButton>
        </div>
      </dialog>

      <dialog
        ref={backToLobbyDialogRef}
        aria-labelledby="arena-back-lobby-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="missed-modal m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <h2
          id="arena-back-lobby-title"
          className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
        >
          {t.arena.backToLobbyConfirmTitle}
        </h2>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          {t.arena.backToLobbyConfirmBody}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <GameButton variant="secondary" onClick={onCloseBackToLobby}>
            {t.arena.backToLobbyCancelAction}
          </GameButton>
          <GameButton variant="primary" onClick={onConfirmBackToLobby}>
            {t.arena.backToLobbyConfirmAction}
          </GameButton>
        </div>
      </dialog>
    </>
  );
}

"use client";

import { useLocale } from "@/components/LocaleProvider";
import { Dialog, GameButton } from "@/components/ui";
import type { ExitFlowMessages } from "@/lib/exit-flow-i18n";

interface ArenaDialogsProps {
  showImage: boolean;
  imageUrl?: string;
  imageAlt?: string;
  showPauseOption: boolean;
  exitText: ExitFlowMessages;
  zoomOpen: boolean;
  endConfirmOpen: boolean;
  backToLobbyOpen: boolean;
  onCloseZoom: () => void;
  onCloseEndConfirm: () => void;
  onPauseInstead: () => void;
  onConfirmFinish: () => void;
  onCloseBackToLobby: () => void;
  onConfirmBackToLobby: () => void;
}

export function ArenaDialogs({
  showImage,
  imageUrl,
  imageAlt,
  showPauseOption,
  exitText,
  zoomOpen,
  endConfirmOpen,
  backToLobbyOpen,
  onCloseZoom,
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
        <Dialog
          open={zoomOpen}
          onClose={onCloseZoom}
          title={t.arena.zoomDialogTitle}
          closeLabel={t.arena.zoomCloseEsc}
          size="xl"
        >
          <div className="flex items-center justify-center rounded-control bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={imageAlt || t.arena.zoomExpandedAlt}
              className="max-h-[70dvh] w-auto max-w-full object-contain"
            />
          </div>
        </Dialog>
      )}

      <Dialog
        open={endConfirmOpen}
        onClose={onCloseEndConfirm}
        title={exitText.teacherEndConfirmTitle}
        footer={
          <>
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
          </>
        }
      >
        {exitText.teacherEndConfirmBodyBoard}
      </Dialog>

      <Dialog
        open={backToLobbyOpen}
        onClose={onCloseBackToLobby}
        title={t.arena.backToLobbyConfirmTitle}
        size="sm"
        footer={
          <>
            <GameButton variant="secondary" onClick={onCloseBackToLobby}>
              {t.arena.backToLobbyCancelAction}
            </GameButton>
            <GameButton variant="primary" onClick={onConfirmBackToLobby}>
              {t.arena.backToLobbyConfirmAction}
            </GameButton>
          </>
        }
      >
        {t.arena.backToLobbyConfirmBody}
      </Dialog>
    </>
  );
}

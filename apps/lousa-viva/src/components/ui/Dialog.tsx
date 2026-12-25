"use client";

import { useId, useRef, type ReactNode } from "react";
import { useLocale } from "@/components/LocaleProvider";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";
import { GameButton } from "./GameButton";
import { CloseIcon } from "./UiIcons";

export type DialogSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<DialogSize, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-5xl",
};

const PLACEMENT_CLASSES = {
  center:
    "sm:m-auto sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:rounded-card sm:border",
  side: "sm:ml-auto sm:mr-0 sm:my-0 sm:h-dvh sm:max-h-dvh sm:rounded-none sm:border-l",
};

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Controls that stay visible under the title while the body scrolls. */
  toolbar?: ReactNode;
  /** Actions that stay visible at the bottom, main action last. */
  footer?: ReactNode;
  /** "actions" stacks the buttons on phones; "custom" leaves the layout to the caller. */
  footerLayout?: "actions" | "custom";
  size?: DialogSize;
  /** "side" opens as a full-height panel on the right from 640px up. */
  placement?: keyof typeof PLACEMENT_CLASSES;
  /** Blocks closing while an action is running. */
  busy?: boolean;
  closeLabel?: string;
  children?: ReactNode;
}

/**
 * Modal window over native `<dialog>`: focus stays inside, Esc and a click
 * outside close it and focus returns to the opener. Bottom sheet below 640px.
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  toolbar,
  footer,
  footerLayout = "actions",
  size = "md",
  placement = "center",
  busy = false,
  closeLabel,
  children,
}: DialogProps) {
  const { t } = useLocale();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useAccessibleDialog(dialogRef, open, onClose, !busy);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      {...({ closedby: busy ? "none" : "any" } as Record<string, string>)}
      className={`app-dialog mx-0 mb-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-card border-t border-line bg-surface p-0 text-left text-content shadow-overlay ${PLACEMENT_CLASSES[placement]} ${SIZE_CLASSES[size]}`}
    >
      <header className="shrink-0 border-b border-line py-3 pl-5 pr-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-2">
            <h2
              id={titleId}
              className="break-words text-lg font-bold leading-snug text-content"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-content-muted">{subtitle}</p>
            )}
          </div>
          <GameButton
            variant="icon"
            size="sm"
            disabled={busy}
            aria-label={closeLabel ?? t.common.close}
            onClick={onClose}
            className="shrink-0"
          >
            <CloseIcon />
          </GameButton>
        </div>
        {toolbar && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {toolbar}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 text-sm text-content">
        {children}
      </div>

      {footer && (
        <footer
          className={`shrink-0 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 ${
            footerLayout === "actions"
              ? "flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end"
              : ""
          }`}
        >
          {footer}
        </footer>
      )}
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  /** What happens if the person goes ahead. */
  children: ReactNode;
  /** Names the action, such as "Delete lesson"; never just "OK". */
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

/** Asks before deleting or ending something. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      busy={busy}
      footer={
        <>
          <GameButton variant="secondary" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </GameButton>
          <GameButton
            variant="danger"
            solidDanger
            loading={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </GameButton>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

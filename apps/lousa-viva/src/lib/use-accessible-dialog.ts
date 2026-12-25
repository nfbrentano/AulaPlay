"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";

/**
 * Coordinates native HTML `<dialog>` open/close state with `closedby="any"` and
 * pointer outside-click fallback for Safari / older engines (RNF04). With
 * `dismissible` false, Esc and outside clicks are ignored until it is true again.
 */
export function useAccessibleDialog(
  dialogRef: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  dismissible = true,
): void {
  // A window removed while open never gets `close()`, and the browser only
  // returns focus to the opener on close. A layout effect runs before removal.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [dialogRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [dialogRef, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // The browser reports `close` a moment later. If the window was opened
    // again meanwhile, that report is about the previous time: ignore it.
    const handleClose = () => {
      if (dialog.open) return;
      dialog.returnValue = "";
      onClose();
    };
    // Esc and outside clicks go through `onClose` so that the state of the
    // page changes right away, not only when `close` arrives.
    const handleCancel = (event: Event) => {
      if (event.target !== dialog) return;
      event.preventDefault();
      if (dismissible) onClose();
    };
    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    const removeBaseListeners = () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
    };

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.target === dialog &&
          (e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom)
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (dismissible && pressedOutside && isOutside(e)) onClose();
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      return () => {
        removeBaseListeners();
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return removeBaseListeners;
  }, [dialogRef, onClose, dismissible]);
}

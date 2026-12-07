"use client";

import { useEffect, useRef, useState } from "react";
import type { GameSessionQuestionStat } from "@lousa-viva/contracts/schemas";

interface ReviewMissedModalProps {
  open: boolean;
  missedQuestions: readonly GameSessionQuestionStat[];
  onClose: () => void;
}

export function ReviewMissedModal({
  open,
  missedQuestions,
  onClose,
}: ReviewMissedModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setCurrentIndex(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      return () => {
        dialog.removeEventListener("close", handleClose);
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose]);

  const current = missedQuestions[currentIndex];
  const closedByProps = { closedby: "any" } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="missed-review-title"
      {...closedByProps}
      className="missed-modal m-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <div>
          <h1 id="missed-review-title" className="text-lg font-bold">
            Revisão Focada — Pontos de Atenção (
            {missedQuestions.length > 0 ? currentIndex + 1 : 0}/
            {missedQuestions.length})
          </h1>
          <p className="text-xs text-slate-600">
            Somente questões abaixo de 70% de acerto. O placar final permanece
            inalterado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Fechar
        </button>
      </div>

      {current && (
        <div className="space-y-4 px-6 py-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
              Acerto da turma: {current.accuracyPercent}%
            </span>
            {current.bnccCode && (
              <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900">
                BNCC: {current.bnccCode}
              </span>
            )}
          </div>

          <p className="text-xl font-bold leading-snug text-slate-900">
            {current.prompt}
          </p>

          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
            <p className="text-sm font-extrabold">
              Gabarito Correto: Alternativa {current.correctOptionId}
            </p>
            <p className="mt-1 text-sm">
              {current.explanation ??
                "Reforce este conceito com a turma destacando os pontos principais do slide correspondente."}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
        <button
          type="button"
          disabled={currentIndex <= 0}
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"
        >
          ← Anterior
        </button>
        <button
          type="button"
          disabled={currentIndex >= missedQuestions.length - 1}
          onClick={() =>
            setCurrentIndex((i) =>
              Math.min(missedQuestions.length - 1, i + 1),
            )
          }
          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
        >
          Próxima →
        </button>
      </div>
    </dialog>
  );
}

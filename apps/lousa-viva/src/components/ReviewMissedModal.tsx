"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameSessionQuestionStat } from "@lousa-viva/contracts/schemas";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";

interface ReviewMissedModalProps {
  open: boolean;
  missedQuestions: readonly GameSessionQuestionStat[];
  onClose: () => void;
  onCreateReinforcement?: (useAi: boolean) => Promise<void>;
  reinforcementBusy?: "direct" | "ai" | null;
  reinforcementError?: string | null;
}

export function ReviewMissedModal({
  open,
  missedQuestions,
  onClose,
  onCreateReinforcement,
  reinforcementBusy = null,
  reinforcementError = null,
}: ReviewMissedModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setCurrentIndex(0);
    }
  }, [open]);

  const stableOnClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useAccessibleDialog(dialogRef, open, stableOnClose);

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

      {reinforcementError && (
        <div
          role="alert"
          className="mx-6 mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-950"
        >
          {reinforcementError}
        </div>
      )}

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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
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

        {onCreateReinforcement && missedQuestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={reinforcementBusy !== null}
              onClick={() => void onCreateReinforcement(false)}
              className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              {reinforcementBusy === "direct"
                ? "Montando..."
                : "Criar Quiz de Reforço"}
            </button>
            <button
              type="button"
              disabled={reinforcementBusy !== null}
              onClick={() => void onCreateReinforcement(true)}
              className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50"
            >
              {reinforcementBusy === "ai"
                ? "Gerando com IA..."
                : "Variações com IA"}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

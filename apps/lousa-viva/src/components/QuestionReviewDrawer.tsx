"use client";

import { useEffect, useRef, useState } from "react";
import type { OptionId, TimeLimitSeconds } from "@lousa-viva/contracts";
import {
  ALLOWED_TIME_LIMITS,
  canDisableQuestion,
  type EditableDeckQuestion,
  type GameAction,
} from "@/lib/game-engine";

interface QuestionReviewDrawerProps {
  open: boolean;
  questions: readonly EditableDeckQuestion[];
  dispatch: (action: GameAction) => void;
  onClose: () => void;
}

export function QuestionReviewDrawer({
  open,
  questions,
  dispatch,
  onClose,
}: QuestionReviewDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [guardWarning, setGuardWarning] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setGuardWarning(null);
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

    // Fallback light-dismiss for browsers lacking native closedby="any" (e.g. Safari)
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

  const activeCount = questions.filter((q) => q.enabled).length;
  const closedByProps = { closedby: "any" } as Record<string, string>;

  function handleToggleQuestion(questionId: string) {
    if (!canDisableQuestion(questions, questionId)) {
      setGuardWarning(
        "Pelo menos 1 questão precisa permanecer ativa para iniciar o jogo.",
      );
      return;
    }
    setGuardWarning(null);
    dispatch({ type: "TOGGLE_QUESTION_ENABLED", questionId });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="review-drawer-title"
      {...closedByProps}
      className="review-drawer fixed inset-y-0 right-0 m-0 ml-auto h-dvh max-h-dvh w-full max-w-2xl border-l border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <div>
          <h1 id="review-drawer-title" className="text-xl font-bold">
            Revisar Perguntas ({activeCount}/{questions.length} ativas)
          </h1>
          <p className="text-xs text-slate-600">
            Edite enunciados, gabarito, tempo ou ative/desative questões antes
            da partida.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => dispatch({ type: "SHUFFLE_QUESTIONS" })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Embaralhar
          </button>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Fechar revisão de perguntas"
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Concluir
          </button>
        </div>
      </div>

      {guardWarning && (
        <div
          role="alert"
          className="mx-6 mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950"
        >
          {guardWarning}
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
        {questions.map((question, idx) => (
          <article
            key={question.id}
            className={`rounded-xl border p-4 ${
              question.enabled
                ? "border-slate-200 bg-slate-50/70"
                : "border-slate-200 bg-slate-100/60 opacity-65"
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-800">
                  Q{idx + 1}
                </span>
                {question.confidence === "needs_review" && (
                  <span
                    title="Gerada ou completada com apoio de IA — confira rapidamente"
                    className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900"
                  >
                    IA
                  </span>
                )}
                {question.bnccCode && (
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800">
                    {question.bnccCode}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  Tempo:
                  <select
                    value={question.timeLimitSeconds}
                    onChange={(e) =>
                      dispatch({
                        type: "UPDATE_QUESTION",
                        questionId: question.id,
                        patch: {
                          timeLimitSeconds: Number(
                            e.target.value,
                          ) as TimeLimitSeconds,
                        },
                      })
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  >
                    {ALLOWED_TIME_LIMITS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}s
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => handleToggleQuestion(question.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                    question.enabled
                      ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                      : "bg-slate-200 text-slate-800 hover:bg-slate-300"
                  }`}
                >
                  {question.enabled ? "Ativa" : "Desativada"}
                </button>
              </div>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Enunciado
              <textarea
                rows={2}
                value={question.prompt}
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_QUESTION",
                    questionId: question.id,
                    patch: { prompt: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal text-slate-900"
              />
            </label>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {question.options.map((option) => (
                <div key={option.id} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`correct-${question.id}`}
                    checked={question.correctOptionId === option.id}
                    aria-label={`Marcar alternativa ${option.id} como correta`}
                    onChange={() =>
                      dispatch({
                        type: "UPDATE_QUESTION",
                        questionId: question.id,
                        patch: { correctOptionId: option.id as OptionId },
                      })
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                  <span className="w-5 text-xs font-bold text-slate-700">
                    {option.id})
                  </span>
                  <input
                    type="text"
                    value={option.text}
                    onChange={(e) =>
                      dispatch({
                        type: "UPDATE_QUESTION",
                        questionId: question.id,
                        patch: {
                          options: question.options.map((opt) =>
                            opt.id === option.id
                              ? { ...opt, text: e.target.value }
                              : opt,
                          ),
                        },
                      })
                    }
                    className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    </dialog>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { OptionId, TimeLimitSeconds } from "@lousa-viva/contracts";
import {
  ALLOWED_TIME_LIMITS,
  canDeleteQuestion,
  canDisableQuestion,
  type EditableDeckQuestion,
  type GameAction,
} from "@/lib/game-engine";
import { useAccessibleDialog } from "@/lib/use-accessible-dialog";

interface QuestionReviewDrawerProps {
  open: boolean;
  questions: readonly EditableDeckQuestion[];
  dispatch: (action: GameAction) => void;
  onClose: () => void;
  canSaveDeck?: boolean;
  onSaveDeck?: (asCopy: boolean) => Promise<void>;
  onExportDeck?: () => void;
  onRegenerateQuestion?: (question: EditableDeckQuestion) => Promise<void>;
}

export function QuestionReviewDrawer({
  open,
  questions,
  dispatch,
  onClose,
  canSaveDeck = false,
  onSaveDeck,
  onExportDeck,
  onRegenerateQuestion,
}: QuestionReviewDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [guardWarning, setGuardWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setGuardWarning(null);
      setSaveFeedback(null);
    }
  }, [open]);

  const stableOnClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useAccessibleDialog(dialogRef, open, stableOnClose);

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

  function handleDeleteQuestion(questionId: string) {
    if (!canDeleteQuestion(questions, questionId)) {
      setGuardWarning(
        "O baralho precisa de no mínimo 1 questão ativa. Adicione outra questão antes de excluir esta.",
      );
      return;
    }
    setGuardWarning(null);
    dispatch({ type: "DELETE_QUESTION", questionId });
  }

  async function handleSaveClick(asCopy: boolean) {
    if (!onSaveDeck) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      await onSaveDeck(asCopy);
      setSaveFeedback({
        kind: "ok",
        text: asCopy
          ? "Cópia salva em 'Meus baralhos recentes'."
          : "Alterações salvas definitivamente no seu baralho.",
      });
    } catch (err) {
      setSaveFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível salvar o baralho agora.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateClick(question: EditableDeckQuestion) {
    if (!onRegenerateQuestion) return;
    setRegeneratingId(question.id);
    setSaveFeedback(null);
    try {
      await onRegenerateQuestion(question);
      setSaveFeedback({
        kind: "ok",
        text: "Questão regenerada com IA! Revise o texto antes de salvar.",
      });
    } catch (err) {
      setSaveFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Não foi possível regenerar a questão com IA.",
      });
    } finally {
      setRegeneratingId(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="review-drawer-title"
      {...closedByProps}
      className="review-drawer fixed inset-y-0 right-0 m-0 ml-auto flex h-dvh max-h-dvh w-full max-w-2xl flex-col border-l border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h1 id="review-drawer-title" className="text-xl font-bold">
            Editor do Baralho ({activeCount}/{questions.length} ativas)
          </h1>
          <p className="text-xs text-slate-600">
            Adicione, duplique, edite explicação/BNCC e salve definitivamente em
            sua conta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setGuardWarning(null);
              dispatch({ type: "ADD_QUESTION" });
            }}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            + Nova Questão
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "SHUFFLE_QUESTIONS" })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Embaralhar
          </button>
          {onExportDeck && (
            <button
              type="button"
              onClick={onExportDeck}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Exportar .aulaplay.json
            </button>
          )}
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

      {onSaveDeck && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5">
          <span className="text-xs text-slate-600">
            {canSaveDeck
              ? "Salve as edições no Firestore para reutilizar em próximas aulas."
              : "Faça login para salvar alterações no seu acervo."}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canSaveDeck || saving}
              onClick={() => void handleSaveClick(false)}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Salvar alterações no meu baralho"}
            </button>
            <button
              type="button"
              disabled={!canSaveDeck || saving}
              onClick={() => void handleSaveClick(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              Salvar como cópia
            </button>
          </div>
        </div>
      )}

      {guardWarning && (
        <div
          role="alert"
          className="mx-6 mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-950"
        >
          {guardWarning}
        </div>
      )}

      {saveFeedback && (
        <div
          role={saveFeedback.kind === "error" ? "alert" : "status"}
          className={`mx-6 mt-4 rounded-lg border px-4 py-2.5 text-xs font-semibold ${
            saveFeedback.kind === "error"
              ? "border-red-200 bg-red-50 text-red-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {saveFeedback.text}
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

              <div className="flex flex-wrap items-center gap-2">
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

                {onRegenerateQuestion && (
                  <button
                    type="button"
                    disabled={regeneratingId === question.id}
                    onClick={() => void handleRegenerateClick(question)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {regeneratingId === question.id
                      ? "Gerando..."
                      : "Regenerar com IA"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setGuardWarning(null);
                    dispatch({
                      type: "DUPLICATE_QUESTION",
                      questionId: question.id,
                    });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Duplicar
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleQuestion(question.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    question.enabled
                      ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                      : "bg-slate-200 text-slate-800 hover:bg-slate-300"
                  }`}
                >
                  {question.enabled ? "Ativa" : "Desativada"}
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(question.id)}
                  aria-label={`Excluir questão ${idx + 1}`}
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Excluir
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

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                Explicação / Gabarito comentado
                <input
                  type="text"
                  value={question.explanation ?? ""}
                  placeholder="Opcional: exibido ao revelar o gabarito"
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_QUESTION",
                      questionId: question.id,
                      patch: { explanation: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Código BNCC
                <input
                  type="text"
                  value={question.bnccCode ?? ""}
                  placeholder="Ex.: EF07CI02"
                  maxLength={32}
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_QUESTION",
                      questionId: question.id,
                      patch: { bnccCode: e.target.value.toUpperCase() },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal uppercase text-slate-900"
                />
              </label>
            </div>
          </article>
        ))}
      </div>
    </dialog>
  );
}

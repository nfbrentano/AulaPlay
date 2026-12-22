"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GameDeck, PublicGameSession } from "@lousa-viva/contracts/schemas";
import { useAuth } from "@/components/AuthProvider";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { formatMessage, type MessagesDictionary } from "@/lib/i18n";
import { getActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  buildApiUrl,
  buildTranslatedDeckCopy,
  consumeClientIngestWarning,
  DECK_TRANSLATION_LANGUAGES,
  regenerateSingleQuestionWithKeyClient,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
  translateDeckClient,
  type ClientAiKey,
  type DeckTranslationLanguageCode,
  type TranslateDeckProgress,
} from "@/lib/client-ingest";
import { buildGameDeckFromMatchState } from "@/lib/deck-portability";
import {
  loadDeckFactBankSummary,
  type FactBankSummary,
} from "@/lib/fact-store-idb";
import {
  ANAGRAM_MAX_RECOMMENDED_CHARS,
  createInitialMatchState,
  extractAnagramChars,
  gameReducer,
  GAMESHOW_BONUS_INTERVAL_OPTIONS,
  getActiveQuestions,
  getGameshowState,
  getTugOfWarState,
  MEMORY_GAME_PAIR_OPTIONS,
  resetMatchStateToLobby,
  resolveAnagramTargetText,
  resolveUnjumbleTargetSentence,
  SPEAKING_TIMER_OPTIONS,
  tokenizeUnjumbleSentence,
  TUG_OF_WAR_TARGET_OPTIONS,
  WHEEL_MAX_SLICES,
  WHEEL_SPIN_COUNT_OPTIONS,
  type AnswerTurnMode,
  type EditableDeckQuestion,
  type GameAction,
  type GameDynamic,
  type MatchState,
} from "@/lib/game-engine";
import { loadMatchState, saveMatchState } from "@/lib/match-storage";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherSession,
  saveTeacherDeck,
} from "@/lib/teacher-firestore";
import { DeckTranslationModal } from "./DeckTranslationModal";
import { LobbyShareDevicesPanel } from "./LobbyShareDevicesPanel";
import { QuestionReviewDrawer } from "./QuestionReviewDrawer";

interface LobbyClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
  safeReturnUrl?: string;
}

function getDynamicCards(
  t: MessagesDictionary,
): ReadonlyArray<{
  id: GameDynamic;
  title: string;
  subtitle: string;
}> {
  return [
    {
      id: "team_battle",
      title: t.lobby.dynTeamBattleTitle,
      subtitle: t.lobby.dynTeamBattleSub,
    },
    {
      id: "classic",
      title: t.lobby.dynClassicTitle,
      subtitle: t.lobby.dynClassicSub,
    },
    {
      id: "collective_challenge",
      title: t.lobby.dynCollectiveTitle,
      subtitle: t.lobby.dynCollectiveSub,
    },
    {
      id: "tug_of_war",
      title: t.lobby.dynTugTitle,
      subtitle: t.lobby.dynTugSub,
    },
    {
      id: "memory_game",
      title: t.lobby.dynMemoryTitle,
      subtitle: t.lobby.dynMemorySub,
    },
    {
      id: "gameshow_quiz",
      title: t.lobby.dynGameshowTitle,
      subtitle: t.lobby.dynGameshowSub,
    },
    {
      id: "open_the_box",
      title: t.lobby.dynOpenBoxTitle,
      subtitle: t.lobby.dynOpenBoxSub,
    },
    {
      id: "anagram",
      title: t.lobby.dynAnagramTitle,
      subtitle: t.lobby.dynAnagramSub,
    },
    {
      id: "speaking_cards",
      title: t.lobby.dynSpeakingTitle,
      subtitle: t.lobby.dynSpeakingSub,
    },
    {
      id: "unjumble",
      title: t.lobby.dynUnjumbleTitle,
      subtitle: t.lobby.dynUnjumbleSub,
    },
    {
      id: "flash_cards",
      title: t.lobby.dynFlashCardsTitle,
      subtitle: t.lobby.dynFlashCardsSub,
    },
    {
      id: "spin_the_wheel",
      title: t.lobby.dynSpinWheelTitle,
      subtitle: t.lobby.dynSpinWheelSub,
    },
  ];
}

function getDynamicHeaderBadge(
  dynamic: GameDynamic,
  t: MessagesDictionary,
): string {
  switch (dynamic) {
    case "collective_challenge":
      return t.lobby.badgeCollective;
    case "tug_of_war":
      return t.lobby.badgeTug;
    case "memory_game":
      return t.lobby.badgeMemory;
    case "gameshow_quiz":
      return t.lobby.badgeGameshow;
    case "open_the_box":
      return t.lobby.badgeOpenBox;
    case "anagram":
      return t.lobby.badgeAnagram;
    case "speaking_cards":
      return t.lobby.badgeSpeaking;
    case "unjumble":
      return t.lobby.badgeUnjumble;
    case "flash_cards":
      return t.lobby.badgeFlashCards;
    case "spin_the_wheel":
      return t.lobby.badgeSpinWheel;
    default:
      return t.lobby.badgeTeams;
  }
}

function initState(
  initialSession: PublicGameSession | null,
): MatchState | null {
  if (initialSession) {
    return createInitialMatchState(initialSession);
  }
  return null;
}

function shouldResetMatchForLobbyAction(
  prev: MatchState,
  action: GameAction,
): boolean {
  if (prev.phase === "LOBBY") return false;
  switch (action.type) {
    case "SET_DYNAMIC":
      return action.dynamic !== prev.dynamic;
    case "SET_TURN_MODE":
    case "SET_TEAM_COUNT":
    case "SET_TUG_OF_WAR_TARGET":
    case "SET_MEMORY_PAIRS":
    case "SET_GAMESHOW_BONUS_INTERVAL":
    case "SET_OPEN_BOX_BONUS":
    case "SET_ANAGRAM_HINT_ALLOWED":
    case "SET_SPEAKING_OPTIONS":
    case "SET_UNJUMBLE_OPTIONS":
    case "SET_FLASHCARDS_OPTIONS":
    case "SET_WHEEL_OPTIONS":
    case "ADD_QUESTION":
    case "UPDATE_QUESTION":
    case "DUPLICATE_QUESTION":
    case "DELETE_QUESTION":
    case "TOGGLE_QUESTION_ENABLED":
    case "SHUFFLE_QUESTIONS":
    case "REPLACE_TRANSLATED_DECK":
      return true;
    default:
      return false;
  }
}

export function LobbyClient({
  sessionId: propSessionId,
  initialSession,
  safeReturnUrl,
}: LobbyClientProps) {
  const sessionId = resolveDynamicRouteParam(
    propSessionId,
    "session",
    /^\/lobby\/([^/]+)/,
  );
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLocale();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [ingestWarning, setIngestWarning] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<
    "pptx" | "pdf" | null
  >(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [factBankSummary, setFactBankSummary] =
    useState<FactBankSummary | null>(null);
  const [translatePopoverOpen, setTranslatePopoverOpen] = useState(false);
  const [selectedTargetLang, setSelectedTargetLang] =
    useState<DeckTranslationLanguageCode>("en");
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] =
    useState<TranslateDeckProgress | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translateNoKeyWarning, setTranslateNoKeyWarning] = useState(false);
  const [translationNotice, setTranslationNotice] = useState<string | null>(
    null,
  );
  const [translatedResult, setTranslatedResult] = useState<{
    deck: GameDeck;
    targetLanguage: DeckTranslationLanguageCode;
  } | null>(null);
  const [savingTranslationMode, setSavingTranslationMode] = useState<
    "new" | "replace" | null
  >(null);
  const [translationSaveError, setTranslationSaveError] = useState<
    string | null
  >(null);
  const translationAbortRef = useRef<AbortController | null>(null);
  const activeAiKeyRef = useRef<ClientAiKey | null>(null);

  useEffect(() => {
    return () => {
      translationAbortRef.current?.abort();
    };
  }, []);

  const [current, setCurrent] = useState<MatchState | null>(() =>
    initState(initialSession),
  );
  const initialSessionRef = useRef(initialSession);
  initialSessionRef.current = initialSession;

  useEffect(() => {
    const warning = consumeClientIngestWarning(sessionId);
    if (warning) {
      setIngestWarning(warning);
    }
  }, [sessionId]);

  useEffect(() => {
    const stored = loadMatchState(sessionId);
    if (stored) {
      setCurrent(stored);
      return;
    }

    if (initialSessionRef.current) {
      const created = createInitialMatchState(initialSessionRef.current);
      setCurrent(created);
      saveMatchState(created);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        if (shouldUseClientSideIngest()) {
          if (user?.uid) {
            const saved = await loadTeacherSession(user.uid, sessionId);
            if (!cancelled && saved?.session) {
              const created = createInitialMatchState(saved.session);
              setCurrent(created);
              saveMatchState(created);
              return;
            }
          }
          if (!cancelled) setLoadFailed(true);
          return;
        }

        const res = await fetch(buildApiUrl(`/api/sessions/${sessionId}`));
        if (!res.ok) {
          if (!cancelled) setLoadFailed(true);
          return;
        }
        const sessionData = (await res.json()) as PublicGameSession;
        if (!cancelled) {
          const created = createInitialMatchState(sessionData);
          setCurrent(created);
          saveMatchState(created);
        }
      } catch {
        if (!cancelled) setLoadFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [sessionId, user?.uid]);

  useEffect(() => {
    const deckId = current?.deckId;
    if (!deckId) {
      setFactBankSummary(null);
      return;
    }
    let cancelled = false;
    void loadDeckFactBankSummary(deckId)
      .then((info) => {
        if (!cancelled) {
          setFactBankSummary(info);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFactBankSummary(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [current?.deckId]);

  function safeDispatch(action: Parameters<typeof gameReducer>[1]) {
    setCurrent((prev) => {
      if (!prev) return prev;
      const base =
        prev.phase !== "LOBBY" && shouldResetMatchForLobbyAction(prev, action)
          ? resetMatchStateToLobby(prev)
          : prev;
      const next = gameReducer(base, action);
      saveMatchState(next);
      return next;
    });
  }

  function handleContinueGame() {
    if (!current) return;
    saveMatchState(current);
    router.push(`/play/${sessionId}`);
  }

  function handleStartGame() {
    if (!current) return;
    const started = gameReducer(current, {
      type: "START_GAME",
      nowMs: Date.now(),
    });
    saveMatchState(started);
    router.push(`/play/${sessionId}`);
  }

  async function handleSaveDeckToAccount(asCopy: boolean) {
    if (!current || !user?.uid) {
      throw new Error(t.lobby.saveLoginRequired);
    }
    const deck = buildGameDeckFromMatchState(current, { asCopy });
    await saveTeacherDeck(user.uid, deck, current.source);
    const updatedState: MatchState = {
      ...current,
      deckId: deck.deckId,
      lessonId: deck.lessonId,
      lessonTitle: deck.title,
      bnccCodes: deck.metadata.bnccCodes,
    };
    setCurrent(updatedState);
    saveMatchState(updatedState);
  }

  async function handleRegenerateQuestionWithAi(
    question: EditableDeckQuestion,
  ) {
    if (!current) return;
    const aiKey = user?.uid
      ? await getActiveAiKeyForTeacher(user.uid)
      : null;
    if (!aiKey) {
      throw new Error(STATIC_VISION_GUIDANCE_MESSAGE);
    }
    const fresh = await regenerateSingleQuestionWithKeyClient(
      question,
      current.lessonTitle,
      aiKey,
      { deckId: current.deckId },
    );
    safeDispatch({
      type: "UPDATE_QUESTION",
      questionId: question.id,
      patch: {
        prompt: fresh.prompt,
        options: fresh.options,
        correctOptionId: fresh.correctOptionId,
        explanation: fresh.explanation,
        bnccCode: fresh.bnccCode,
      },
    });
  }

  async function handleExportDeck(format: "pptx" | "pdf") {
    if (!current || activeQuestions.length === 0 || exportingFormat) return;
    setExportError(null);
    setExportingFormat(format);
    try {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      const deck = buildGameDeckFromMatchState(current);
      const { exportDeckAsPdf, exportDeckAsPptx } = await import(
        "@/lib/deck-export"
      );
      if (format === "pptx") {
        await exportDeckAsPptx(deck, current.lessonTitle);
      } else {
        await exportDeckAsPdf(deck, current.lessonTitle);
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : t.lobby.exportErrorFallback,
      );
    } finally {
      setExportingFormat(null);
    }
  }

  function getTranslationLangLabel(code: DeckTranslationLanguageCode): string {
    if (code === "es") return t.lobby.translateLangEs;
    if (code === "fr") return t.lobby.translateLangFr;
    return t.lobby.translateLangEn;
  }

  async function handleOpenTranslatePopover() {
    if (!current || isTranslating) return;
    setTranslationError(null);
    setTranslationNotice(null);

    if (translatePopoverOpen) {
      setTranslatePopoverOpen(false);
      return;
    }

    const aiKey = user?.uid
      ? await getActiveAiKeyForTeacher(user.uid).catch(() => null)
      : null;

    if (!aiKey) {
      activeAiKeyRef.current = null;
      setTranslatePopoverOpen(false);
      setTranslateNoKeyWarning(true);
      return;
    }

    activeAiKeyRef.current = aiKey;
    setTranslateNoKeyWarning(false);
    setTranslatePopoverOpen(true);
  }

  async function handleStartTranslation(
    targetLang: DeckTranslationLanguageCode = selectedTargetLang,
  ) {
    if (!current || activeQuestions.length === 0 || isTranslating) return;

    const aiKey =
      activeAiKeyRef.current ??
      (user?.uid
        ? await getActiveAiKeyForTeacher(user.uid).catch(() => null)
        : null);

    if (!aiKey) {
      setTranslatePopoverOpen(false);
      setTranslateNoKeyWarning(true);
      return;
    }

    activeAiKeyRef.current = aiKey;
    setTranslateNoKeyWarning(false);
    setTranslatePopoverOpen(false);
    setTranslationError(null);
    setTranslationNotice(null);
    setTranslationSaveError(null);

    const controller = new AbortController();
    translationAbortRef.current = controller;
    const sourceDeck = buildGameDeckFromMatchState(current);
    setIsTranslating(true);
    setTranslationProgress({
      completedQuestions: 0,
      totalQuestions: sourceDeck.questions.length,
      currentBatch: 1,
      totalBatches: sourceDeck.questions.length > 30 ? Math.ceil(sourceDeck.questions.length / 10) : 1,
    });

    try {
      const translated = await translateDeckClient(
        sourceDeck,
        targetLang,
        aiKey,
        {
          signal: controller.signal,
          onProgress: (progress) => {
            setTranslationProgress(progress);
          },
        },
      );
      if (controller.signal.aborted) {
        return;
      }
      setTranslatedResult({
        deck: translated,
        targetLanguage: targetLang,
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        return;
      }
      setTranslationError(
        err instanceof Error && err.message.trim()
          ? err.message
          : t.lobby.translateErrorFallback,
      );
    } finally {
      if (translationAbortRef.current === controller) {
        translationAbortRef.current = null;
      }
      setIsTranslating(false);
      setTranslationProgress(null);
    }
  }

  function handleCancelTranslation() {
    translationAbortRef.current?.abort();
    translationAbortRef.current = null;
    setIsTranslating(false);
    setTranslationProgress(null);
  }

  async function handleSaveTranslatedAsNew() {
    if (!current || !translatedResult || savingTranslationMode) return;
    if (!user?.uid) {
      setTranslationSaveError(t.lobby.saveLoginRequired);
      return;
    }

    setTranslationSaveError(null);
    setSavingTranslationMode("new");
    try {
      const copyDeck = buildTranslatedDeckCopy(
        translatedResult.deck,
        translatedResult.targetLanguage,
      );
      await saveTeacherDeck(user.uid, copyDeck, current.source);
      setTranslatedResult(null);
      setTranslationNotice(
        formatMessage(t.lobby.translateSavedNewNotice, {
          title: copyDeck.title,
        }),
      );
    } catch (err) {
      setTranslationSaveError(
        err instanceof Error ? err.message : t.lobby.translateErrorFallback,
      );
    } finally {
      setSavingTranslationMode(null);
    }
  }

  async function handleReplaceCurrentDeck() {
    if (!current || !translatedResult || savingTranslationMode) return;

    setTranslationSaveError(null);
    setSavingTranslationMode("replace");
    try {
      const { deck: translated, targetLanguage } = translatedResult;
      const byId = new Map(translated.questions.map((q) => [q.id, q]));
      const mergedQuestions = current.questions.map((existing) => {
        const nextQ = byId.get(existing.id);
        if (!nextQ) return existing;
        return {
          ...existing,
          prompt: nextQ.prompt,
          options: nextQ.options.map((opt) => ({ ...opt })),
          correctOptionId: nextQ.correctOptionId,
          ...(nextQ.explanation !== undefined
            ? { explanation: nextQ.explanation }
            : {}),
          ...(nextQ.targetAnswer !== undefined
            ? { targetAnswer: nextQ.targetAnswer }
            : {}),
          ...(nextQ.targetSentence !== undefined
            ? { targetSentence: nextQ.targetSentence }
            : {}),
        };
      });

      safeDispatch({
        type: "REPLACE_TRANSLATED_DECK",
        title: translated.title,
        questions: translated.questions,
      });

      if (user?.uid) {
        const updatedDeck = buildGameDeckFromMatchState({
          ...current,
          lessonTitle: translated.title,
          questions: mergedQuestions,
        });
        await saveTeacherDeck(user.uid, updatedDeck, current.source);
      }

      setTranslatedResult(null);
      setTranslationNotice(
        formatMessage(t.lobby.translateReplacedNotice, {
          lang: getTranslationLangLabel(targetLanguage),
        }),
      );
    } catch (err) {
      setTranslationSaveError(
        err instanceof Error ? err.message : t.lobby.translateErrorFallback,
      );
    } finally {
      setSavingTranslationMode(null);
    }
  }

  if (loadFailed) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {t.lobby.notFoundTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {t.lobby.notFoundHint}
          </p>
          <Link
            href="/"
            className="touch-target mt-6 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {t.lobby.backHomeBtn}
          </Link>
        </div>
      </main>
    );
  }

  if (!current) {
    return (
      <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-lg items-center justify-center">
        <progress aria-label={t.lobby.loadingAria} className="loading-spinner" />
      </main>
    );
  }

  const activeQuestions = getActiveQuestions(current.questions);
  const dynamicCards = getDynamicCards(t);
  const hasInProgressMatch =
    current.phase !== "LOBBY" && current.phase !== "FINISHED";

  return (
    <main className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <div className="mobile-safe-shell mx-auto w-full max-w-6xl flex-1">
        {/* Cabeçalho da Aula */}
        <header className="mb-6 sm:mb-8 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-700 px-3.5 py-1 text-xs font-semibold text-white">
                {getDynamicHeaderBadge(current.dynamic, t)}
              </span>
              {current.subject && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {current.subject}
                </span>
              )}
              {current.grade && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {current.grade}
                </span>
              )}
              {current.bnccCodes.map((code) => (
                <span
                  key={code}
                  className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                >
                  {code}
                </span>
              ))}
              {factBankSummary && (
                <span
                  title={formatMessage(t.lobby.vectorBankTitle, {
                    model: factBankSummary.embeddingModel,
                  })}
                  className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200"
                >
                  {formatMessage(t.lobby.vectorBankBadge, {
                    count: factBankSummary.totalFacts,
                  })}
                </span>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">
              {current.lessonTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {formatMessage(t.lobby.questionsReadyLine, {
                count: activeQuestions.length,
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {safeReturnUrl ? (
              <a
                href={safeReturnUrl}
                className="min-h-[44px] touch-target inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t.lobby.backToLesson}
              </a>
            ) : (
              <Link
                href="/"
                className="min-h-[44px] touch-target inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t.lobby.headerBackHomeBtn}
              </Link>
            )}
            <LanguageToggle />
            <ThemeToggle />
            <button
              type="button"
              disabled={activeQuestions.length === 0 || exportingFormat !== null}
              aria-busy={exportingFormat === "pptx"}
              onClick={() => void handleExportDeck("pptx")}
              className="touch-target rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {exportingFormat === "pptx"
                ? t.lobby.exportingPptx
                : t.lobby.exportPptx}
            </button>
            <button
              type="button"
              disabled={activeQuestions.length === 0 || exportingFormat !== null}
              aria-busy={exportingFormat === "pdf"}
              onClick={() => void handleExportDeck("pdf")}
              className="touch-target rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {exportingFormat === "pdf"
                ? t.lobby.exportingPdf
                : t.lobby.exportPdf}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-h-[44px] rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-900 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              {formatMessage(t.lobby.reviewQuestionsBtn, {
                count: activeQuestions.length,
              })}
            </button>
            <div className="relative">
              <button
                type="button"
                disabled={activeQuestions.length === 0 || isTranslating}
                aria-expanded={translatePopoverOpen}
                aria-busy={isTranslating}
                onClick={() => void handleOpenTranslatePopover()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-950 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-200 dark:hover:bg-violet-900/60"
              >
                {isTranslating ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-violet-600 border-t-transparent dark:border-violet-300 dark:border-t-transparent"
                    />
                    <span>
                      {formatMessage(t.lobby.translatingProgress, {
                        count:
                          translationProgress?.totalQuestions ??
                          activeQuestions.length,
                      })}
                    </span>
                  </>
                ) : (
                  t.lobby.translateDeckBtn
                )}
              </button>

              {translatePopoverOpen && !isTranslating && (
                <div
                  role="dialog"
                  aria-label={t.lobby.translatePopoverTitle}
                  className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    {t.lobby.translatePopoverTitle}
                  </p>
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    {DECK_TRANSLATION_LANGUAGES.map((lang) => {
                      const label = getTranslationLangLabel(lang.code);
                      const selected = selectedTargetLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedTargetLang(lang.code)}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors ${
                            selected
                              ? "border-violet-500 bg-violet-50 text-violet-950 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-100"
                              : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          }`}
                        >
                          <span>{label}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            {lang.shortTag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setTranslatePopoverOpen(false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {t.lobby.translateCancelBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleStartTranslation(selectedTargetLang)
                      }
                      className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                    >
                      {t.lobby.translateStartBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
            {hasInProgressMatch ? (
              <div className="hidden lg:inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {t.lobby.newMatchBtn}
                </button>
                <button
                  type="button"
                  onClick={handleContinueGame}
                  className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 px-6 py-2.5 text-base font-bold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  {t.lobby.continueGameBtn}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartGame}
                className="hidden lg:inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                {t.lobby.startGameBtn}
              </button>
            )}
          </div>
        </header>

        {hasInProgressMatch && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3.5 text-emerald-950 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">{t.lobby.resumeBannerTitle}</p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium opacity-90">
                {t.lobby.resumeBannerDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStartGame}
                className="min-h-[44px] rounded-xl border border-emerald-400 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-emerald-950 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"
              >
                {t.lobby.newMatchBtn}
              </button>
              <button
                type="button"
                onClick={handleContinueGame}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {t.lobby.continueGameBtn}
              </button>
            </div>
          </div>
        )}

        {isTranslating && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-violet-300 bg-violet-50 px-4 py-3 text-sm text-violet-950 shadow-sm dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-100"
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="h-5 w-5 animate-spin rounded-full border-2 border-violet-600 border-t-transparent dark:border-violet-300 dark:border-t-transparent"
              />
              <div>
                <p className="font-bold">
                  {formatMessage(t.lobby.translatingProgress, {
                    count:
                      translationProgress?.totalQuestions ??
                      activeQuestions.length,
                  })}
                </p>
                {translationProgress && translationProgress.totalBatches > 1 && (
                  <p className="mt-0.5 text-xs opacity-90">
                    {formatMessage(t.lobby.translatingBatchProgress, {
                      batch: translationProgress.currentBatch,
                      totalBatches: translationProgress.totalBatches,
                      done: translationProgress.completedQuestions,
                      total: translationProgress.totalQuestions,
                    })}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelTranslation}
              className="min-h-[38px] rounded-lg border border-violet-400 bg-white px-3.5 py-1.5 text-xs font-bold text-violet-950 hover:bg-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 dark:border-violet-700 dark:bg-slate-900 dark:text-violet-100 dark:hover:bg-slate-800"
            >
              {t.lobby.translateCancelBtn}
            </button>
          </div>
        )}

        {translateNoKeyWarning && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{t.lobby.translateNoKeyWarning}</p>
              <Link
                href="/admin"
                className="font-bold underline hover:text-amber-800 dark:hover:text-amber-100"
              >
                {t.lobby.translateAdminLink}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setTranslateNoKeyWarning(false)}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/60"
            >
              {t.common.close}
            </button>
          </div>
        )}

        {translationError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-medium">{translationError}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleStartTranslation(selectedTargetLang)}
                className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600"
              >
                {t.lobby.translateRetryBtn}
              </button>
              <button
                type="button"
                onClick={() => setTranslationError(null)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-900 hover:bg-red-100 dark:text-red-200 dark:hover:bg-red-900/60"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}

        {translationNotice && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
          >
            <p className="font-semibold">{translationNotice}</p>
            <button
              type="button"
              onClick={() => setTranslationNotice(null)}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
            >
              {t.common.close}
            </button>
          </div>
        )}

        {exportError && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-medium">{exportError}</p>
            <button
              type="button"
              onClick={() => setExportError(null)}
              aria-label={t.lobby.closeExportErrAria}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-red-900 hover:bg-red-100 dark:text-red-200 dark:hover:bg-red-900/60"
            >
              {t.common.close}
            </button>
          </div>
        )}

        {ingestWarning && (
          <div
            role="status"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <div>
              <p className="font-bold">{t.lobby.ingestWarningTitle}</p>
              <p className="mt-0.5 text-amber-900 dark:text-amber-200">{ingestWarning}</p>
            </div>
            <button
              type="button"
              onClick={() => setIngestWarning(null)}
              aria-label={t.lobby.dismissWarningAria}
              className="rounded-lg px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/60"
            >
              {t.common.close}
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Dinâmicas de Jogo */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.lobby.dynamicSectionTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {formatMessage(t.lobby.dynamicSectionSub, {
                count: activeQuestions.length,
              })}
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {dynamicCards.map((card) => {
                const selected = current.dynamic === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() =>
                      safeDispatch({ type: "SET_DYNAMIC", dynamic: card.id })
                    }
                    aria-pressed={selected}
                    className={`flex flex-col items-start rounded-xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/60"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700"
                    }`}
                  >
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {card.title}
                    </span>
                    <span className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {card.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {current.dynamic === "tug_of_war" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.tugTargetLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {TUG_OF_WAR_TARGET_OPTIONS.map((target) => {
                      const active =
                        getTugOfWarState(current).targetPulls === target;
                      return (
                        <button
                          key={target}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_TUG_OF_WAR_TARGET",
                              targetPulls: target,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                            active
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {formatMessage(t.lobby.tugPullsOption, { target })}
                        </button>
                      );
                    })}
                    {!TUG_OF_WAR_TARGET_OPTIONS.includes(
                      getTugOfWarState(current).targetPulls as 3 | 5 | 8,
                    ) && (
                      <span className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white">
                        {formatMessage(
                          getTugOfWarState(current).targetPulls === 1
                            ? t.lobby.tugPullSingular
                            : t.lobby.tugPullsOption,
                          { target: getTugOfWarState(current).targetPulls },
                        )}{" "}
                        {t.lobby.tugAutoTag}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {activeQuestions.length <
                  getTugOfWarState(current).targetPulls
                    ? formatMessage(t.lobby.tugShortDeckHint, {
                        count: activeQuestions.length,
                      })
                    : t.lobby.tugDefaultHint}
                </p>
              </div>
            )}

            {current.dynamic === "memory_game" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.memoryPairsLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {MEMORY_GAME_PAIR_OPTIONS.map((pairOpt) => {
                      const isActive = current.memoryPairs === pairOpt;
                      const tooMany = pairOpt > activeQuestions.length;
                      return (
                        <button
                          key={pairOpt}
                          type="button"
                          disabled={tooMany}
                          aria-pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_MEMORY_PAIRS",
                              pairs: pairOpt,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-40 ${
                            isActive
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {formatMessage(t.lobby.memoryPairsOption, {
                            count: pairOpt,
                          })}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {activeQuestions.length < current.memoryPairs
                    ? formatMessage(t.lobby.memoryShortDeckHint, {
                        count: activeQuestions.length,
                      })
                    : t.lobby.memoryDefaultHint}
                </p>
              </div>
            )}

            {current.dynamic === "gameshow_quiz" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.gameshowBonusLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {GAMESHOW_BONUS_INTERVAL_OPTIONS.map((intervalOpt) => {
                      const isActive =
                        getGameshowState(current).bonusInterval === intervalOpt;
                      return (
                        <button
                          key={intervalOpt}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_GAMESHOW_BONUS_INTERVAL",
                              bonusInterval: intervalOpt,
                            })
                          }
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                            isActive
                              ? "bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {formatMessage(t.lobby.gameshowIntervalOption, {
                            count: intervalOpt,
                          })}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {activeQuestions.length <=
                  getGameshowState(current).bonusInterval
                    ? formatMessage(t.lobby.gameshowShortDeckHint, {
                        count: activeQuestions.length,
                      })
                    : t.lobby.gameshowDefaultHint}
                </p>
              </div>
            )}

            {current.dynamic === "open_the_box" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-800/70 dark:bg-teal-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.openBoxBonusLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { enabled: true, label: t.lobby.includeBtn },
                      { enabled: false, label: t.lobby.disableBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.enabled)}
                        type="button"
                        aria-pressed={
                          (current.openBoxBonusEnabled ?? true) === opt.enabled
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_OPEN_BOX_BONUS",
                            enabled: opt.enabled,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.openBoxBonusEnabled ?? true) === opt.enabled
                            ? "bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {activeQuestions.length > 20
                    ? formatMessage(t.lobby.openBoxOver20Hint, {
                        count: activeQuestions.length,
                      })
                    : formatMessage(t.lobby.openBoxUnder20Hint, {
                        count: activeQuestions.length,
                      })}
                  {(current.openBoxBonusEnabled ?? true) &&
                    t.lobby.openBoxBonusSuffix}
                </p>
              </div>
            )}

            {current.dynamic === "anagram" && (
              <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800/70 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.anagramHintLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { allowed: true, label: t.lobby.allowHintBtn },
                      { allowed: false, label: t.lobby.noHintBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.allowed)}
                        type="button"
                        aria-pressed={
                          (current.anagramHintAllowed ?? true) === opt.allowed
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_ANAGRAM_HINT_ALLOWED",
                            allowed: opt.allowed,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.anagramHintAllowed ?? true) === opt.allowed
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {t.lobby.anagramHint}
                </p>
                {activeQuestions.some(
                  (q) =>
                    extractAnagramChars(resolveAnagramTargetText(q)).length >
                    ANAGRAM_MAX_RECOMMENDED_CHARS,
                ) && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                  >
                    {formatMessage(t.lobby.anagramLongWarning, {
                      count: activeQuestions.filter(
                        (q) =>
                          extractAnagramChars(resolveAnagramTargetText(q))
                            .length > ANAGRAM_MAX_RECOMMENDED_CHARS,
                      ).length,
                      max: ANAGRAM_MAX_RECOMMENDED_CHARS,
                    })}
                  </p>
                )}
              </div>
            )}

            {current.dynamic === "flash_cards" && (
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800/70 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.flashShuffleLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { shuffleEnabled: true, label: t.lobby.shuffleCardsBtn },
                      { shuffleEnabled: false, label: t.lobby.deckOrderBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.shuffleEnabled)}
                        type="button"
                        aria-pressed={
                          (current.flashCardsShuffleEnabled ?? true) ===
                          opt.shuffleEnabled
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_FLASHCARDS_OPTIONS",
                            shuffleEnabled: opt.shuffleEnabled,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.flashCardsShuffleEnabled ?? true) ===
                          opt.shuffleEnabled
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.flashInvertLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { invertSides: false, label: t.lobby.promptOnFrontBtn },
                      { invertSides: true, label: t.lobby.answerOnFrontBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.invertSides)}
                        type="button"
                        aria-pressed={
                          (current.flashCardsInvertSides ?? false) ===
                          opt.invertSides
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_FLASHCARDS_OPTIONS",
                            invertSides: opt.invertSides,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.flashCardsInvertSides ?? false) ===
                          opt.invertSides
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {t.lobby.flashCardsHint}
                </p>
              </div>
            )}

            {current.dynamic === "spin_the_wheel" && (
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800/70 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.wheelRemoveLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { remove: true, label: t.lobby.wheelRemoveBtn },
                      { remove: false, label: t.lobby.wheelKeepBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.remove)}
                        type="button"
                        aria-pressed={
                          (current.wheelRemoveAfterSpin ?? true) === opt.remove
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_WHEEL_OPTIONS",
                            removeAfterSpin: opt.remove,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.wheelRemoveAfterSpin ?? true) === opt.remove
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!(current.wheelRemoveAfterSpin ?? true) && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {t.lobby.wheelSpinsLabel}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {WHEEL_SPIN_COUNT_OPTIONS.map((spinOpt) => {
                        const isActive =
                          (current.wheelMaxSpins ?? null) === spinOpt;
                        const deckCount = Math.min(
                          activeQuestions.length,
                          WHEEL_MAX_SLICES,
                        );
                        return (
                          <button
                            key={spinOpt === null ? "deck" : String(spinOpt)}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              safeDispatch({
                                type: "SET_WHEEL_OPTIONS",
                                maxSpins: spinOpt,
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                              isActive
                                ? "bg-indigo-600 text-white"
                                : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            }`}
                          >
                            {spinOpt === null
                              ? formatMessage(t.lobby.wheelSpinsDeckOption, {
                                  count: deckCount,
                                })
                              : formatMessage(t.lobby.wheelSpinsOption, {
                                  count: spinOpt,
                                })}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {activeQuestions.length > WHEEL_MAX_SLICES
                    ? formatMessage(t.lobby.wheelOverSlicesHint, {
                        count: activeQuestions.length,
                        max: WHEEL_MAX_SLICES,
                      })
                    : formatMessage(t.lobby.wheelNormalHint, {
                        count: activeQuestions.length,
                      })}
                </p>
              </div>
            )}

            {current.dynamic === "speaking_cards" && (
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/70 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.speakingShuffleLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { shuffle: true, label: t.lobby.speakingShuffleBtn },
                      { shuffle: false, label: t.lobby.deckOrderBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.shuffle)}
                        type="button"
                        aria-pressed={
                          (current.speakingShuffleEnabled ?? true) ===
                          opt.shuffle
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_SPEAKING_OPTIONS",
                            shuffleEnabled: opt.shuffle,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.speakingShuffleEnabled ?? true) ===
                          opt.shuffle
                            ? "bg-emerald-700 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.speakingTimerLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {SPEAKING_TIMER_OPTIONS.map((secOpt) => {
                      const isActive =
                        (current.speakingTimerSeconds ?? null) === secOpt;
                      return (
                        <button
                          key={secOpt === null ? "none" : String(secOpt)}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_SPEAKING_OPTIONS",
                              timerSeconds: secOpt,
                            })
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                            isActive
                              ? "bg-emerald-700 text-white"
                              : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          {secOpt === null ? t.lobby.noTimerBtn : `${secOpt}s`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {t.lobby.speakingModeHint}
                </p>
              </div>
            )}

            {current.dynamic === "unjumble" && (
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-800/70 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.unjumbleAutoCheckLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { autoCheck: true, label: t.lobby.autoBtn },
                      { autoCheck: false, label: t.lobby.manualVerifyBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.autoCheck)}
                        type="button"
                        aria-pressed={
                          (current.unjumbleAutoCheck ?? true) === opt.autoCheck
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_UNJUMBLE_OPTIONS",
                            autoCheck: opt.autoCheck,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.unjumbleAutoCheck ?? true) === opt.autoCheck
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {t.lobby.unjumbleHintLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { hintAllowed: true, label: t.lobby.allowHintBtn },
                      { hintAllowed: false, label: t.lobby.noHintBtn },
                    ].map((opt) => (
                      <button
                        key={String(opt.hintAllowed)}
                        type="button"
                        aria-pressed={
                          (current.unjumbleHintAllowed ?? true) ===
                          opt.hintAllowed
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_UNJUMBLE_OPTIONS",
                            hintAllowed: opt.hintAllowed,
                          })
                        }
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                          (current.unjumbleHintAllowed ?? true) ===
                          opt.hintAllowed
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {t.lobby.unjumbleDesc}
                </p>

                {activeQuestions.some(
                  (q) =>
                    tokenizeUnjumbleSentence(resolveUnjumbleTargetSentence(q))
                      .length < 2,
                ) && (
                  <p
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                  >
                    {formatMessage(t.lobby.unjumbleShortWarning, {
                      count: activeQuestions.filter(
                        (q) =>
                          tokenizeUnjumbleSentence(
                            resolveUnjumbleTargetSentence(q),
                          ).length < 2,
                      ).length,
                    })}
                  </p>
                )}
              </div>
            )}

            {(current.dynamic === "team_battle" ||
              (current.dynamic === "gameshow_quiz" &&
                current.teams.length > 1)) && (
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {t.lobby.turnModeLabel}
                </span>
                {(
                  [
                    { id: "simultaneous", label: t.lobby.turnSimultaneous },
                    { id: "turn_based", label: t.lobby.turnBased },
                  ] as Array<{ id: AnswerTurnMode; label: string }>
                ).map((modeOpt) => (
                  <button
                    key={modeOpt.id}
                    type="button"
                    aria-pressed={current.turnMode === modeOpt.id}
                    onClick={() =>
                      safeDispatch({
                        type: "SET_TURN_MODE",
                        turnMode: modeOpt.id,
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      current.turnMode === modeOpt.id
                        ? "bg-slate-900 text-white dark:bg-indigo-600"
                        : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {modeOpt.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Equipes (2 a 6) ou Modo Turma Toda / Flash Cards */}
          {current.dynamic === "flash_cards" ? (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 sm:p-6 shadow-sm dark:border-indigo-900 dark:bg-indigo-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.lobby.flashSidebarTitle}
                </h2>
                <span className="rounded-full bg-indigo-700 px-3 py-1 text-xs font-bold text-white">
                  {t.lobby.flashSidebarBadge}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.lobby.flashSidebarDesc}
              </p>
            </section>
          ) : current.dynamic === "collective_challenge" ? (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-6 shadow-sm dark:border-emerald-900 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.lobby.collectiveSidebarTitle}
                </h2>
                <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                  {t.lobby.collectiveSidebarBadge}
                </span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                {t.lobby.collectiveSidebarDesc}
              </p>
              <ul className="mt-4 space-y-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  {t.lobby.collectiveBullet1}
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  {t.lobby.collectiveBullet2}
                </li>
                <li className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900 dark:bg-slate-900">
                  {t.lobby.collectiveBullet3}
                </li>
              </ul>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {current.dynamic === "tug_of_war"
                    ? t.lobby.teamsDuelingTitle
                    : current.dynamic === "memory_game"
                      ? current.teams.length === 1
                        ? t.lobby.teamsMemoryOne
                        : t.lobby.teamsMemoryTwo
                      : (current.dynamic === "gameshow_quiz" ||
                            current.dynamic === "open_the_box" ||
                            current.dynamic === "anagram" ||
                            current.dynamic === "speaking_cards" ||
                            current.dynamic === "unjumble" ||
                            current.dynamic === "spin_the_wheel") &&
                          current.teams.length === 1
                        ? current.dynamic === "speaking_cards"
                          ? t.lobby.teamsSpeakingOne
                          : t.lobby.teamsWholeClassOne
                        : formatMessage(t.lobby.teamsCountTitle, {
                            count: current.teams.length,
                          })}
                </h2>
                {current.dynamic === "tug_of_war" ? (
                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                    {t.lobby.tugSidesBadge}
                  </span>
                ) : current.dynamic === "memory_game" ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { count: 1, label: t.lobby.wholeClassBtn },
                      { count: 2, label: t.lobby.twoTeamsBtn },
                    ].map((opt) => (
                      <button
                        key={opt.count}
                        type="button"
                        aria-pressed={current.teams.length === opt.count}
                        onClick={() =>
                          safeDispatch({
                            type: "SET_TEAM_COUNT",
                            count: opt.count,
                          })
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          current.teams.length === opt.count
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {((current.dynamic === "gameshow_quiz" ||
                      current.dynamic === "open_the_box" ||
                      current.dynamic === "anagram" ||
                      current.dynamic === "speaking_cards" ||
                      current.dynamic === "unjumble" ||
                      current.dynamic === "spin_the_wheel")
                      ? [1, 2, 3, 4, 5, 6]
                      : [2, 3, 4, 5, 6]
                    ).map((count) => (
                      <button
                        key={count}
                        type="button"
                        aria-label={
                          count === 1
                            ? t.lobby.oneTeamAria
                            : formatMessage(t.lobby.nTeamsAria, { count })
                        }
                        aria-pressed={current.teams.length === count}
                        onClick={() =>
                          safeDispatch({ type: "SET_TEAM_COUNT", count })
                        }
                        className={`h-8 min-w-[2rem] px-2 rounded-lg text-xs font-bold ${
                          current.teams.length === count
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 space-y-2.5">
                {current.teams.map((team, idx) => (
                  <div
                    key={team.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    {current.dynamic === "tug_of_war" && (
                      <span className="shrink-0 rounded bg-slate-200 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        {idx === 0 ? t.lobby.leftSideTag : t.lobby.rightSideTag}
                      </span>
                    )}
                    <input
                      type="color"
                      aria-label={formatMessage(t.lobby.teamColorAria, {
                        name: team.name,
                      })}
                      value={team.color}
                      onChange={(e) =>
                        safeDispatch({
                          type: "UPDATE_TEAM",
                          teamId: team.id,
                          name: team.name,
                          color: e.target.value,
                        })
                      }
                      className="h-9 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-1"
                    />
                    <input
                      type="text"
                      aria-label={formatMessage(t.lobby.teamNameAria, {
                        name: team.name,
                      })}
                      value={team.name}
                      onChange={(e) =>
                        safeDispatch({
                          type: "UPDATE_TEAM",
                          teamId: team.id,
                          name: e.target.value,
                          color: team.color,
                        })
                      }
                      className="min-w-0 flex-1 bg-transparent text-base sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Compartilhar para dispositivos (QR Code + PIN, Multi-Salas) */}
        <LobbyShareDevicesPanel
          current={current}
          activeQuestions={activeQuestions}
          userUid={user?.uid}
        />

        {/* Prévia compacta das questões */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {formatMessage(t.lobby.previewHeading, {
                count: activeQuestions.length,
              })}
            </h2>
            <Link
              href="/"
              className="touch-target px-2 text-xs font-semibold text-slate-600 underline hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t.lobby.changeLessonLink}
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeQuestions.map((question, idx) => (
              <div
                key={question.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Q{idx + 1}</span>
                  <div className="flex items-center gap-1.5">
                    {question.confidence === "needs_review" && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {t.drawer.aiBadge}
                      </span>
                    )}
                    <span>{question.timeLimitSeconds}s</span>
                  </div>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {question.prompt}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Barra inferior fixa mobile/tablet para o CTA primário */}
      <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-h-[44px] rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
          >
            {formatMessage(t.lobby.reviewCompactBtn, {
              count: activeQuestions.length,
            })}
          </button>
          {hasInProgressMatch ? (
            <>
              <button
                type="button"
                onClick={handleStartGame}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {t.lobby.newMatchBtn}
              </button>
              <button
                type="button"
                onClick={handleContinueGame}
                className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-bold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {t.lobby.continueCompactBtn}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStartGame}
              className="min-h-[44px] flex-1 rounded-xl bg-indigo-600 px-5 py-3 text-center text-base font-bold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {t.lobby.startGameBtn}
            </button>
          )}
        </div>
      </div>

      <QuestionReviewDrawer
        open={drawerOpen}
        questions={current.questions}
        dispatch={safeDispatch}
        onClose={() => setDrawerOpen(false)}
        canSaveDeck={Boolean(user?.uid)}
        onSaveDeck={handleSaveDeckToAccount}
        onRegenerateQuestion={handleRegenerateQuestionWithAi}
      />

      <DeckTranslationModal
        open={Boolean(translatedResult)}
        translatedDeck={translatedResult?.deck ?? null}
        targetLanguageLabel={
          translatedResult
            ? getTranslationLangLabel(translatedResult.targetLanguage)
            : ""
        }
        savingMode={savingTranslationMode}
        saveError={translationSaveError}
        canSaveNewLesson={Boolean(user?.uid)}
        t={t}
        onSaveAsNew={() => void handleSaveTranslatedAsNew()}
        onReplaceCurrent={() => void handleReplaceCurrentDeck()}
        onClose={() => {
          if (!savingTranslationMode) {
            setTranslatedResult(null);
            setTranslationSaveError(null);
          }
        }}
      />
    </main>
  );
}

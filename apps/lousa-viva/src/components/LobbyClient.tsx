"use client";

import { DeckLanguageFields } from "@/components/DeckLanguageFields";
import { toContentLanguage } from "@/lib/content-language";
import { PreferencesButton } from "@/components/PreferencesButton";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GameDeck, PublicGameSession } from "@lousa-viva/contracts/schemas";
import {
  ActiveSchoolSelector,
  useActiveSchool,
} from "@/components/ActiveSchoolSelector";
import { useAuth } from "@/components/AuthProvider";
import { useLocale } from "@/components/LocaleProvider";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  Dialog,
  DownloadIcon,
  DynamicIcon,
  ErrorState,
  Field,
  GameButton,
  LanguagesIcon,
  ListChecksIcon,
  LoadingState,
  MenuIcon,
  PlayIcon,
  Spinner,
  PageHeader,
  PageShell,
} from "@/components/ui";
import { formatMessage, type MessagesDictionary } from "@/lib/i18n";
import { useEscapeKey } from "@/lib/use-escape-key";
import {
  getActiveAiKeyForTeacher,
  resolveActiveAiKeyForTeacher,
} from "@/lib/admin-firestore";
import {
  buildApiUrl,
  buildTranslatedDeckCopy,
  consumeClientIngestWarning,
  DECK_TRANSLATION_LANGUAGES,
  regenerateSingleQuestionWithKeyClient,
  shortenAnagramAnswersWithKeyClient,
  shouldUseClientSideIngest,
  translateDeckClient,
  type ClientAiKey,
  type DeckTranslationLanguageCode,
  type TranslateDeckProgress,
} from "@/lib/client-ingest";
import {
  generateQuestionDiagramSvg,
  generateQuestionRasterImage,
  resolveRasterAccess,
  type GeneratedQuestionImageResult,
  type QuestionImageMode,
  type RasterAccessResult,
} from "@/lib/ai-question-image";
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
  getIncompleteQuestions,
  getPlayableQuestions,
  skipsTrueFalse,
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
import {
  consumeOpenEditorRequest,
  loadMatchState,
  saveMatchState,
} from "@/lib/match-storage";
import { useDynamicRouteParam } from "@/lib/route-params";
import {
  loadTeacherSession,
  saveTeacherDeck,
} from "@/lib/teacher-firestore";
import { GRADE_LEVELS, gradeOptionLabel } from "@/lib/grade-levels";
import { getSubjectSuggestions } from "@/lib/subject-suggestions";
import { DeckTranslationModal } from "./DeckTranslationModal";
import { LobbyClassField } from "./LobbyClassField";
import { LobbyShareDevicesPanel } from "./LobbyShareDevicesPanel";
import { QuestionReviewDrawer } from "./QuestionReviewDrawer";
import {
  MissingAiKeyError,
  UserMessageError,
  toUserMessage,
} from "@/lib/user-message";

interface LobbyClientProps {
  sessionId: string;
  initialSession: PublicGameSession | null;
  safeReturnUrl?: string;
}

export function getDynamicCards(
  t: MessagesDictionary,
): ReadonlyArray<{
  id: GameDynamic;
  title: string;
  subtitle: string;
  icon: ReactNode;
}> {
  return [
    {
      id: "team_battle",
      title: t.lobby.dynTeamBattleTitle,
      subtitle: t.lobby.dynTeamBattleSub,
      icon: <DynamicIcon dynamic="team_battle" className="h-6 w-6" />,
    },
    {
      id: "classic",
      title: t.lobby.dynClassicTitle,
      subtitle: t.lobby.dynClassicSub,
      icon: <DynamicIcon dynamic="classic" className="h-6 w-6" />,
    },
    {
      id: "collective_challenge",
      title: t.lobby.dynCollectiveTitle,
      subtitle: t.lobby.dynCollectiveSub,
      icon: <DynamicIcon dynamic="collective_challenge" className="h-6 w-6" />,
    },
    {
      id: "tug_of_war",
      title: t.lobby.dynTugTitle,
      subtitle: t.lobby.dynTugSub,
      icon: <DynamicIcon dynamic="tug_of_war" className="h-6 w-6" />,
    },
    {
      id: "memory_game",
      title: t.lobby.dynMemoryTitle,
      subtitle: t.lobby.dynMemorySub,
      icon: <DynamicIcon dynamic="memory_game" className="h-6 w-6" />,
    },
    {
      id: "gameshow_quiz",
      title: t.lobby.dynGameshowTitle,
      subtitle: t.lobby.dynGameshowSub,
      icon: <DynamicIcon dynamic="gameshow_quiz" className="h-6 w-6" />,
    },
    {
      id: "open_the_box",
      title: t.lobby.dynOpenBoxTitle,
      subtitle: t.lobby.dynOpenBoxSub,
      icon: <DynamicIcon dynamic="open_the_box" className="h-6 w-6" />,
    },
    {
      id: "anagram",
      title: t.lobby.dynAnagramTitle,
      subtitle: t.lobby.dynAnagramSub,
      icon: <DynamicIcon dynamic="anagram" className="h-6 w-6" />,
    },
    {
      id: "speaking_cards",
      title: t.lobby.dynSpeakingTitle,
      subtitle: t.lobby.dynSpeakingSub,
      icon: <DynamicIcon dynamic="speaking_cards" className="h-6 w-6" />,
    },
    {
      id: "unjumble",
      title: t.lobby.dynUnjumbleTitle,
      subtitle: t.lobby.dynUnjumbleSub,
      icon: <DynamicIcon dynamic="unjumble" className="h-6 w-6" />,
    },
    {
      id: "flash_cards",
      title: t.lobby.dynFlashCardsTitle,
      subtitle: t.lobby.dynFlashCardsSub,
      icon: <DynamicIcon dynamic="flash_cards" className="h-6 w-6" />,
    },
    {
      id: "spin_the_wheel",
      title: t.lobby.dynSpinWheelTitle,
      subtitle: t.lobby.dynSpinWheelSub,
      icon: <DynamicIcon dynamic="spin_the_wheel" className="h-6 w-6" />,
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

/** Changes to the content of the game, which make it a draft until saved. */
const EDIT_ACTIONS: ReadonlySet<GameAction["type"]> = new Set([
  "UPDATE_QUESTION",
  "ADD_QUESTION",
  "DUPLICATE_QUESTION",
  "DELETE_QUESTION",
  "TOGGLE_QUESTION_ENABLED",
  "SHUFFLE_QUESTIONS",
  "REPLACE_TRANSLATED_DECK",
  "CONVERT_QUESTION_TYPE",
  "ADD_OPTION",
  "REMOVE_OPTION",
]);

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
    case "CONVERT_QUESTION_TYPE":
    case "ADD_OPTION":
    case "REMOVE_OPTION":
      return true;
    default:
      return false;
  }
}

export function LobbyClient(props: LobbyClientProps) {
  const sessionId = useDynamicRouteParam(
    props.sessionId,
    "session",
    /^\/lobby\/([^/]+)/,
  );
  return <LobbyScreen key={sessionId} {...props} sessionId={sessionId} />;
}

function LobbyScreen({
  sessionId,
  initialSession,
  safeReturnUrl,
}: LobbyClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const activeSchool = useActiveSchool(user?.uid);
  const { locale, t } = useLocale();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [metadataDialogOpen, setMetadataDialogOpen] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEscapeKey(optionsOpen, () => setOptionsOpen(false));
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
  const [shorteningAnagram, setShorteningAnagram] = useState(false);
  const [anagramShortenMessage, setAnagramShortenMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [drawerRasterAccess, setDrawerRasterAccess] = useState<
    RasterAccessResult | undefined
  >(undefined);
  const translationAbortRef = useRef<AbortController | null>(null);
  const activeAiKeyRef = useRef<ClientAiKey | null>(null);

  useEffect(() => {
    if (!drawerOpen || !user?.uid) return;
    let cancelled = false;
    void resolveActiveAiKeyForTeacher(user.uid, {
      schoolId: activeSchool.schoolId,
    })
      .then((resolution) => {
        if (cancelled) return;
        if (resolution.status !== "ok") {
          setDrawerRasterAccess(undefined);
          return;
        }
        setDrawerRasterAccess(
          resolveRasterAccess({
            provider: resolution.key.provider,
            scopeType: resolution.key.scopeType,
            schoolAllowAiRasterImages:
              activeSchool.activeSchool?.allowAiRasterImages ?? false,
            schoolAiRasterModel: activeSchool.activeSchool?.aiRasterModel,
          }),
        );
      })
      .catch(() => {
        if (!cancelled) setDrawerRasterAccess(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [
    drawerOpen,
    user?.uid,
    activeSchool.schoolId,
    activeSchool.activeSchool?.allowAiRasterImages,
    activeSchool.activeSchool?.aiRasterModel,
  ]);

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
    if (consumeOpenEditorRequest(sessionId)) setDrawerOpen(true);
  }, [sessionId]);

  useEffect(() => {
    const warning = consumeClientIngestWarning(sessionId);
    if (warning) {
      setIngestWarning(warning);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    setLoadFailed(false);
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

  /** Opens the editor on what is missing. True when the action must not run. */
  function blockIfIncomplete(): boolean {
    if (!current || getIncompleteQuestions(current.questions).length === 0) {
      return false;
    }
    setOptionsOpen(false);
    setBlockedReason(t.drawer.incompleteBlocked);
    setDrawerOpen(true);
    return true;
  }

  function safeDispatch(action: Parameters<typeof gameReducer>[1]) {
    setCurrent((prev) => {
      if (!prev) return prev;
      const base =
        prev.phase !== "LOBBY" && shouldResetMatchForLobbyAction(prev, action)
          ? resetMatchStateToLobby(prev)
          : prev;
      let next = gameReducer(base, action);
      if (next !== base && EDIT_ACTIONS.has(action.type)) {
        next = {
          ...next,
          edited: true,
          ownerUid:
            next.ownerUid !== undefined ? next.ownerUid : (user?.uid ?? null),
        };
      }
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
    if (!current || blockIfIncomplete()) return;
    if (getPlayableQuestions(current).length === 0) return;
    const started = gameReducer(current, {
      type: "START_GAME",
      nowMs: Date.now(),
    });
    saveMatchState(started);
    router.push(`/play/${sessionId}`);
  }

  async function handleSaveDeckToAccount(asCopy: boolean) {
    if (!current || !user?.uid) {
      throw new UserMessageError(t.lobby.saveLoginRequired);
    }
    const deck = buildGameDeckFromMatchState(current, { asCopy });
    await saveTeacherDeck(user.uid, deck, current.source);
    const updatedState: MatchState = {
      ...current,
      edited: false,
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
    const capturedSchoolId = activeSchool.schoolId;
    const resolution = user?.uid
      ? await resolveActiveAiKeyForTeacher(user.uid, {
          schoolId: capturedSchoolId,
        })
      : { status: "missing_key" as const };
    if (resolution.status === "missing_school_key") {
      throw new Error(
        formatMessage(t.errors.missingSchoolAiKey, {
          school: resolution.schoolName,
        }),
      );
    }
    if (resolution.status !== "ok") {
      throw new MissingAiKeyError();
    }
    const fresh = await regenerateSingleQuestionWithKeyClient(
      question,
      current.lessonTitle,
      resolution.key,
      {
        deckId: current.deckId,
        grade: current.grade,
        teacherUid: user?.uid,
      },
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

  async function handleGenerateQuestionImageWithAi(
    question: EditableDeckQuestion,
    mode: QuestionImageMode,
    hint: string,
  ): Promise<GeneratedQuestionImageResult> {
    if (!current) {
      throw new Error("Partida indisponível.");
    }
    const capturedSchoolId = activeSchool.schoolId;
    const resolution = user?.uid
      ? await resolveActiveAiKeyForTeacher(user.uid, {
          schoolId: capturedSchoolId,
        })
      : { status: "missing_key" as const };
    if (resolution.status === "missing_school_key") {
      throw new Error(
        formatMessage(t.errors.missingSchoolAiKey, {
          school: resolution.schoolName,
        }),
      );
    }
    if (resolution.status !== "ok") {
      throw new MissingAiKeyError();
    }

    const lang: "pt" | "en" = current.language === "en" ? "en" : "pt";
    if (mode === "svg") {
      return await generateQuestionDiagramSvg({
        questionPrompt: question.prompt,
        hint,
        grade: current.grade,
        lessonTitle: current.lessonTitle,
        language: lang,
        aiKey: resolution.key,
        teacherUid: user?.uid,
      });
    }

    return await generateQuestionRasterImage({
      questionPrompt: question.prompt,
      hint,
      grade: current.grade,
      lessonTitle: current.lessonTitle,
      language: lang,
      aiKey: resolution.key,
      teacherUid: user?.uid,
      schoolAllowAiRasterImages:
        activeSchool.activeSchool?.allowAiRasterImages ?? false,
      schoolAiRasterModel: activeSchool.activeSchool?.aiRasterModel,
      deckQuestions: current.questions,
      targetQuestionId: question.id,
    });
  }

  async function handleShortenAnagramAnswers() {
    if (!current || shorteningAnagram) return;
    const longQuestions = activeQuestions
      .map((q) => ({
        id: q.id,
        prompt: q.prompt,
        currentText: resolveAnagramTargetText(q),
      }))
      .filter(
        (item) =>
          extractAnagramChars(item.currentText).length >
          ANAGRAM_MAX_RECOMMENDED_CHARS,
      );
    if (longQuestions.length === 0) return;

    const capturedSchoolId = activeSchool.schoolId;
    setAnagramShortenMessage(null);
    setShorteningAnagram(true);
    try {
      const resolution = user?.uid
        ? await resolveActiveAiKeyForTeacher(user.uid, {
            schoolId: capturedSchoolId,
          })
        : { status: "missing_key" as const };
      if (resolution.status === "missing_school_key") {
        setAnagramShortenMessage({
          kind: "error",
          text: formatMessage(t.errors.missingSchoolAiKey, {
            school: resolution.schoolName,
          }),
        });
        return;
      }
      if (resolution.status !== "ok") {
        setAnagramShortenMessage({
          kind: "error",
          text: t.lobby.anagramShortenNoKey,
        });
        return;
      }

      const shortened = await shortenAnagramAnswersWithKeyClient(
        longQuestions,
        resolution.key,
        { maxChars: ANAGRAM_MAX_RECOMMENDED_CHARS, teacherUid: user?.uid },
      );
      if (shortened.size === 0) {
        setAnagramShortenMessage({
          kind: "error",
          text: t.lobby.anagramShortenError,
        });
        return;
      }

      for (const [questionId, targetAnswer] of shortened.entries()) {
        safeDispatch({
          type: "UPDATE_QUESTION",
          questionId,
          patch: { targetAnswer },
        });
      }

      setAnagramShortenMessage({
        kind: "success",
        text:
          shortened.size === longQuestions.length
            ? formatMessage(t.lobby.anagramShortenSuccess, {
                count: shortened.size,
              })
            : formatMessage(t.lobby.anagramShortenPartial, {
                updated: shortened.size,
                total: longQuestions.length,
              }),
      });
    } catch {
      setAnagramShortenMessage({
        kind: "error",
        text: t.lobby.anagramShortenError,
      });
    } finally {
      setShorteningAnagram(false);
    }
  }

  async function handleExportDeck(format: "pptx" | "pdf") {
    if (!current || activeQuestions.length === 0 || exportingFormat) return;
    if (blockIfIncomplete()) return;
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
        toUserMessage(err, t.lobby.exportErrorFallback, locale),
      );
    } finally {
      setExportingFormat(null);
    }
  }

  function getTranslationLangLabel(code: DeckTranslationLanguageCode): string {
    if (code === "pt") return t.lobby.translateLangPt;
    if (code === "es") return t.lobby.translateLangEs;
    if (code === "fr") return t.lobby.translateLangFr;
    return t.lobby.translateLangEn;
  }

  async function handleOpenTranslatePopover() {
    if (!current || isTranslating || blockIfIncomplete()) return;
    setTranslationError(null);
    setTranslationNotice(null);

    if (translatePopoverOpen) {
      setTranslatePopoverOpen(false);
      return;
    }

    const capturedSchoolId = activeSchool.schoolId;
    const resolution = user?.uid
      ? await resolveActiveAiKeyForTeacher(user.uid, {
          schoolId: capturedSchoolId,
        }).catch(() => ({ status: "missing_key" as const }))
      : { status: "missing_key" as const };
    const aiKey = resolution.status === "ok" ? resolution.key : null;

    if (!aiKey) {
      activeAiKeyRef.current = null;
      setTranslatePopoverOpen(false);
      if (resolution.status === "missing_school_key") {
        setTranslationError(
          formatMessage(t.errors.missingSchoolAiKey, {
            school: resolution.schoolName,
          }),
        );
      } else {
        setTranslateNoKeyWarning(true);
      }
      return;
    }

    activeAiKeyRef.current = aiKey;
    setTranslateNoKeyWarning(false);
    const currentDeckLang = current.language;
    if (currentDeckLang && selectedTargetLang === currentDeckLang) {
      const nextFallback = DECK_TRANSLATION_LANGUAGES.find(
        (l) => l.code !== currentDeckLang,
      );
      if (nextFallback) setSelectedTargetLang(nextFallback.code);
    }
    setTranslatePopoverOpen(true);
  }

  async function handleStartTranslation(
    targetLang: DeckTranslationLanguageCode = selectedTargetLang,
  ) {
    if (!current || activeQuestions.length === 0 || isTranslating) return;

    const capturedSchoolId = activeSchool.schoolId;
    const resolvedFallback =
      activeAiKeyRef.current === null && user?.uid
        ? await resolveActiveAiKeyForTeacher(user.uid, {
            schoolId: capturedSchoolId,
          }).catch(() => ({ status: "missing_key" as const }))
        : null;
    const aiKey =
      activeAiKeyRef.current ??
      (resolvedFallback?.status === "ok"
        ? resolvedFallback.key
        : user?.uid
          ? await getActiveAiKeyForTeacher(user.uid, {
              schoolId: capturedSchoolId,
            }).catch(() => null)
          : null);

    if (!aiKey) {
      setTranslatePopoverOpen(false);
      if (resolvedFallback?.status === "missing_school_key") {
        setTranslationError(
          formatMessage(t.errors.missingSchoolAiKey, {
            school: resolvedFallback.schoolName,
          }),
        );
      } else {
        setTranslateNoKeyWarning(true);
      }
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
          teacherUid: user?.uid,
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
        toUserMessage(err, t.lobby.translateErrorFallback, locale),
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
        toUserMessage(err, t.lobby.translateErrorFallback, locale),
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
        language: toContentLanguage(targetLanguage),
      });

      if (user?.uid) {
        const updatedDeck = buildGameDeckFromMatchState({
          ...current,
          lessonTitle: translated.title,
          ...(toContentLanguage(targetLanguage)
            ? {
                language: toContentLanguage(targetLanguage),
                optionsLanguage: undefined,
              }
            : {}),
          questions: mergedQuestions,
        });
        await saveTeacherDeck(user.uid, updatedDeck, current.source);
        // Disabled questions are not in the account: keep them as a draft.
        if (mergedQuestions.every((q) => q.enabled)) {
          setCurrent((prev) => {
            if (!prev) return prev;
            const saved = { ...prev, edited: false };
            saveMatchState(saved);
            return saved;
          });
        }
      }

      setTranslatedResult(null);
      setTranslationNotice(
        formatMessage(t.lobby.translateReplacedNotice, {
          lang: getTranslationLangLabel(targetLanguage),
        }),
      );
    } catch (err) {
      setTranslationSaveError(
        toUserMessage(err, t.lobby.translateErrorFallback, locale),
      );
    } finally {
      setSavingTranslationMode(null);
    }
  }

  if (loadFailed) {
    return (
      <ErrorState
        layout="page"
        title={t.lobby.notFoundTitle}
        description={t.lobby.notFoundHint}
        actions={
          <GameButton variant="primary" href="/" leftIcon={<ArrowLeftIcon />}>
            {t.lobby.backHomeBtn}
          </GameButton>
        }
      />
    );
  }

  if (!current) {
    return (
      <LoadingState layout="page" label={t.lobby.loadingAria} />
    );
  }

  const activeQuestions = getActiveQuestions(current.questions);
  const trueFalseCount = activeQuestions.filter(
    (q) => q.type === "true_false",
  ).length;
  const onlyTrueFalse = trueFalseCount === activeQuestions.length;
  const playableCount = getPlayableQuestions(current).length;
  const dynamicCards = getDynamicCards(t);
  const hasInProgressMatch =
    current.phase !== "LOBBY" && current.phase !== "FINISHED";
  const selectedCard = dynamicCards.find((card) => card.id === current.dynamic);
  const teamsHeading =
    current.dynamic === "tug_of_war"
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
          });
  const usesTeams =
    current.dynamic !== "flash_cards" &&
    current.dynamic !== "collective_challenge";

  return (
    <PageShell
      footer={
        /* Barra inferior fixa: único lugar para iniciar ou continuar a partida */
        <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-page-panel items-center gap-2 2xl:max-w-page-wide">
            <GameButton
              variant="secondary"
              accent="indigo"
              size="sm"
              leftIcon={<ListChecksIcon />}
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden"
            >
              {formatMessage(t.lobby.reviewCompactBtn, {
                count: activeQuestions.length,
              })}
            </GameButton>
            <p className="hidden min-w-0 flex-1 truncate text-sm font-semibold text-slate-700 lg:block dark:text-slate-300">
              {selectedCard?.title}
              {usesTeams && ` · ${teamsHeading}`}
            </p>
            {hasInProgressMatch ? (
              <>
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={handleStartGame}
                >
                  {t.lobby.newMatchBtn}
                </GameButton>
                <GameButton
                  variant="primary"
                  accent="emerald"
                  size="md"
                  rightIcon={<ArrowRightIcon />}
                  onClick={handleContinueGame}
                  className="flex-1 lg:flex-none"
                >
                  <span className="lg:hidden">{t.lobby.continueCompactBtn}</span>
                  <span className="hidden lg:inline">
                    {t.lobby.continueGameBtn}
                  </span>
                </GameButton>
              </>
            ) : (
              <GameButton
                variant="primary"
                size="lg"
                leftIcon={<PlayIcon />}
                onClick={handleStartGame}
                className="flex-1 lg:flex-none"
              >
                {t.lobby.startGameBtn}
              </GameButton>
            )}
          </div>
        </div>
      }
    >
        <PageHeader
          className="mb-6 sm:mb-8"
          eyebrow={
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1 text-xs font-semibold text-white">
                <DynamicIcon dynamic={current.dynamic} className="h-4 w-4 shrink-0" />
                <span>{getDynamicHeaderBadge(current.dynamic, t)}</span>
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
            </>
          }
          title={current.lessonTitle}
          subtitle={
            <>
              {formatMessage(t.lobby.questionsReadyLine, {
                count: activeQuestions.length -
                  getIncompleteQuestions(current.questions).length,
              })}
            </>
          }
          back={
            safeReturnUrl
              ? {
                  href: safeReturnUrl,
                  label: t.lobby.backToLesson,
                  shortLabel: t.common.backShort,
                }
              : {
                  href: "/",
                  label: t.lobby.headerBackHomeBtn,
                  shortLabel: t.common.homeShort,
                }
          }
          menu={
            <div className="relative">
              <GameButton
                leftIcon={<MenuIcon />}
                variant="secondary"
                aria-expanded={optionsOpen}
                aria-controls="lobby-options"
                onClick={() => setOptionsOpen((value) => !value)}
              >
                {t.lobby.optionsBtn}
              </GameButton>
              {optionsOpen && (
                <div
                  aria-hidden="true"
                  className="fixed inset-0 z-30"
                  onClick={() => setOptionsOpen(false)}
                />
              )}
              <div
                id="lobby-options"
                className={`absolute right-0 top-full z-40 mt-2 w-64 max-w-[calc(100vw-2rem)] flex-col items-stretch gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
                  optionsOpen ? "flex" : "hidden"
                }`}
              >
                <PreferencesButton />
                <GameButton
                  variant="secondary"
                  className="w-full"
                  disabled={activeQuestions.length === 0 || exportingFormat !== null}
                  loading={exportingFormat === "pptx"}
                  leftIcon={<DownloadIcon />}
                  onClick={() => void handleExportDeck("pptx")}
                >
                  {exportingFormat === "pptx"
                      ? t.lobby.exportingPptx
                      : t.lobby.exportPptx}
                </GameButton>
                <GameButton
                  variant="secondary"
                  className="w-full"
                  disabled={activeQuestions.length === 0 || exportingFormat !== null}
                  loading={exportingFormat === "pdf"}
                  leftIcon={<DownloadIcon />}
                  onClick={() => void handleExportDeck("pdf")}
                >
                  {exportingFormat === "pdf"
                      ? t.lobby.exportingPdf
                      : t.lobby.exportPdf}
                </GameButton>
              </div>
            </div>
          }
        >
            <ActiveSchoolSelector
              state={activeSchool}
              id="lobby-active-school"
              className="mt-4"
            />
            <DeckLanguageFields
              language={current.language}
              optionsLanguage={current.optionsLanguage}
              onChange={(next) =>
                safeDispatch({ type: "SET_DECK_LANGUAGE", ...next })
              }
            />
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <GameButton
                variant="secondary"
                accent="indigo"
                leftIcon={<ListChecksIcon />}
                onClick={() => setDrawerOpen(true)}
              >
                {formatMessage(t.lobby.reviewQuestionsBtn, {
                  count: activeQuestions.length,
                })}
              </GameButton>
              <GameButton
                variant="secondary"
                onClick={() => setMetadataDialogOpen(true)}
              >
                {t.lobby.editMetadataBtn}
              </GameButton>
            <div className="relative">
              <GameButton
                variant="secondary"
                accent="violet"
                disabled={activeQuestions.length === 0 || isTranslating}
                loading={isTranslating}
                id="translate-deck-btn"
                leftIcon={<LanguagesIcon />}
                onClick={() => void handleOpenTranslatePopover()}
              >
                {isTranslating
                    ? formatMessage(t.lobby.translatingProgress, {
                      count:
                      translationProgress?.totalQuestions ??
                      activeQuestions.length,
                    })
                    : t.lobby.translateDeckBtn}
              </GameButton>

              <Dialog
                open={translatePopoverOpen && !isTranslating}
                onClose={() => setTranslatePopoverOpen(false)}
                title={t.lobby.translatePopoverTitle}
                size="sm"
                footer={
                  <>
                    <GameButton
                      variant="ghost"
                      size="sm"
                      onClick={() => setTranslatePopoverOpen(false)}
                    >
                      {t.lobby.translateCancelBtn}
                    </GameButton>
                    <GameButton
                      variant="primary"
                      accent="violet"
                      size="sm"
                      disabled={selectedTargetLang === current.language}
                      onClick={() =>
                        void handleStartTranslation(selectedTargetLang)
                      }
                    >
                      {t.lobby.translateStartBtn}
                    </GameButton>
                  </>
                }
              >
                <div className="flex flex-col gap-2">
                  {DECK_TRANSLATION_LANGUAGES.map((lang) => {
                    const label = getTranslationLangLabel(lang.code);
                    const selected = selectedTargetLang === lang.code;
                    const isSameAsDeck = current.language === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        disabled={isSameAsDeck}
                        aria-pressed={selected}
                        onClick={() => setSelectedTargetLang(lang.code)}
                        className={`touch-target flex min-h-[44px] items-center justify-between rounded-xl border px-3 py-2 text-left text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          selected
                            ? "border-violet-500 bg-violet-50 text-violet-950 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-100"
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <span>
                          {label}
                          {isSameAsDeck ? ` (${t.lobby.translateCurrentTag})` : ""}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          {lang.shortTag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Dialog>
            </div>
            </div>
        </PageHeader>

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
          </div>
        )}

        {isTranslating && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-violet-300 bg-violet-50 px-4 py-3 text-sm text-violet-950 shadow-sm dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-100"
          >
            <div className="flex items-center gap-3">
              <Spinner size={20} inherit />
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
            <GameButton
              variant="secondary"
              accent="violet"
              size="sm"
              onClick={handleCancelTranslation}
            >
              {t.lobby.translateCancelBtn}
            </GameButton>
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
            <GameButton
              variant="ghost"
              size="sm"
              onClick={() => setTranslateNoKeyWarning(false)}
            >
              {t.common.close}
            </GameButton>
          </div>
        )}

        {translationError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-medium">{translationError}</p>
            <div className="flex items-center gap-2">
              <GameButton
                variant="danger"
                solidDanger
                size="sm"
                onClick={() => void handleStartTranslation(selectedTargetLang)}
              >
                {t.lobby.translateRetryBtn}
              </GameButton>
              <GameButton
                variant="ghost"
                size="sm"
                onClick={() => setTranslationError(null)}
              >
                {t.common.close}
              </GameButton>
            </div>
          </div>
        )}

        {translationNotice && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
          >
            <p className="font-semibold">{translationNotice}</p>
            <GameButton
              variant="ghost"
              size="sm"
              onClick={() => setTranslationNotice(null)}
            >
              {t.common.close}
            </GameButton>
          </div>
        )}

        {exportError && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-sm dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-medium">{exportError}</p>
            <GameButton
              variant="icon"
              size="sm"
              onClick={() => setExportError(null)}
              aria-label={t.lobby.closeExportErrAria}
            >
              <CloseIcon />
            </GameButton>
          </div>
        )}

        {ingestWarning && (
          <div
            role="status"
            className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <div>
              {ingestWarning !== t.library.historyNotSaved && (
                <p className="font-bold">{t.lobby.ingestWarningTitle}</p>
              )}
              <p className="mt-0.5 text-amber-900 dark:text-amber-200">{ingestWarning}</p>
            </div>
            <GameButton
              variant="icon"
              size="sm"
              onClick={() => setIngestWarning(null)}
              aria-label={t.lobby.dismissWarningAria}
            >
              <CloseIcon />
            </GameButton>
          </div>
        )}

        {user?.uid && (
          <LobbyClassField
            uid={user.uid}
            value={current.classGroup ?? ""}
            onChange={(classGroup) => {
              const next = { ...current, classGroup };
              setCurrent(next);
              saveMatchState(next);
            }}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Dinâmicas de Jogo */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.lobby.dynamicSectionTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {formatMessage(t.lobby.dynamicSectionSub, {
                count: playableCount,
              })}
            </p>
            {skipsTrueFalse(current.dynamic) && trueFalseCount > 0 && (
              <p
                role="status"
                className="mt-2 text-sm font-semibold text-amber-900 dark:text-amber-200"
              >
                {playableCount === 0
                  ? t.lobby.gameNeedsMultipleChoice
                  : trueFalseCount === 1
                    ? t.lobby.oneTrueFalseSkipped
                    : formatMessage(t.lobby.trueFalseSkipped, {
                        count: trueFalseCount,
                      })}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {dynamicCards.map((card) => {
                const selected = current.dynamic === card.id;
                const unavailable = onlyTrueFalse && skipsTrueFalse(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      if (unavailable) return;
                      safeDispatch({ type: "SET_DYNAMIC", dynamic: card.id });
                    }}
                    aria-pressed={selected}
                    aria-disabled={unavailable || undefined}
                    className={`flex flex-col items-start gap-2 rounded-xl border-2 p-3 text-left transition sm:flex-row sm:gap-3.5 sm:p-4 xl:flex-col xl:gap-2.5 ${
                      unavailable ? "cursor-not-allowed border-dashed " : ""
                    }${
                      selected
                        ? "border-indigo-600 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/60"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        selected
                          ? "bg-primary text-on-primary shadow-xs"
                          : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      }`}
                    >
                      {card.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">
                        {card.title}
                      </span>
                      <span className="mt-1 hidden text-xs text-slate-600 sm:block dark:text-slate-400">
                        {card.subtitle}
                      </span>
                      {unavailable && (
                        <span className="mt-1 block text-xs font-semibold text-amber-900 dark:text-amber-200">
                          {t.lobby.gameNeedsMultipleChoice}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-sm text-slate-600 sm:hidden dark:text-slate-400">
              {selectedCard?.subtitle}
            </p>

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
                        <GameButton
                          key={target}
                          variant="secondary"
                          size="sm"
                          pressed={active}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_TUG_OF_WAR_TARGET",
                              targetPulls: target,
                            })
                          }
                        >
                          {formatMessage(t.lobby.tugPullsOption, { target })}
                        </GameButton>
                      );
                    })}
                    {!TUG_OF_WAR_TARGET_OPTIONS.includes(
                      getTugOfWarState(current).targetPulls as 3 | 5 | 8,
                    ) && (
                      <span className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary">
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
                        <GameButton
                          key={pairOpt}
                          variant="secondary"
                          size="sm"
                          disabled={tooMany}
                          pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_MEMORY_PAIRS",
                              pairs: pairOpt,
                            })
                          }
                        >
                          {formatMessage(t.lobby.memoryPairsOption, {
                            count: pairOpt,
                          })}
                        </GameButton>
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
                        <GameButton
                          key={intervalOpt}
                          variant="secondary"
                          accent="amber"
                          size="sm"
                          pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_GAMESHOW_BONUS_INTERVAL",
                              bonusInterval: intervalOpt,
                            })
                          }
                        >
                          {formatMessage(t.lobby.gameshowIntervalOption, {
                            count: intervalOpt,
                          })}
                        </GameButton>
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
                      <GameButton
                        key={String(opt.enabled)}
                        variant="secondary"
                        accent="emerald"
                        size="sm"
                        pressed={
                          (current.openBoxBonusEnabled ?? true) === opt.enabled
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_OPEN_BOX_BONUS",
                            enabled: opt.enabled,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                      <GameButton
                        key={String(opt.allowed)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.anagramHintAllowed ?? true) === opt.allowed
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_ANAGRAM_HINT_ALLOWED",
                            allowed: opt.allowed,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                  <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                    <p role="status">
                      {formatMessage(t.lobby.anagramLongWarning, {
                        count: activeQuestions.filter(
                          (q) =>
                            extractAnagramChars(resolveAnagramTargetText(q))
                              .length > ANAGRAM_MAX_RECOMMENDED_CHARS,
                        ).length,
                        max: ANAGRAM_MAX_RECOMMENDED_CHARS,
                      })}
                    </p>
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      disabled={shorteningAnagram}
                      loading={shorteningAnagram}
                      onClick={() => void handleShortenAnagramAnswers()}
                      className="shrink-0"
                    >
                      {shorteningAnagram
                        ? t.lobby.anagramShorteningBtn
                        : t.lobby.anagramShortenBtn}
                    </GameButton>
                  </div>
                )}
                {anagramShortenMessage && (
                  <p
                    role={
                      anagramShortenMessage.kind === "error"
                        ? "alert"
                        : "status"
                    }
                    className={
                      anagramShortenMessage.kind === "error"
                        ? "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                        : "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                    }
                  >
                    {anagramShortenMessage.text}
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
                      <GameButton
                        key={String(opt.shuffleEnabled)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.flashCardsShuffleEnabled ?? true) ===
                          opt.shuffleEnabled
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_FLASHCARDS_OPTIONS",
                            shuffleEnabled: opt.shuffleEnabled,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                      <GameButton
                        key={String(opt.invertSides)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.flashCardsInvertSides ?? false) ===
                          opt.invertSides
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_FLASHCARDS_OPTIONS",
                            invertSides: opt.invertSides,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                      <GameButton
                        key={String(opt.remove)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.wheelRemoveAfterSpin ?? true) === opt.remove
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_WHEEL_OPTIONS",
                            removeAfterSpin: opt.remove,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                          <GameButton
                            key={spinOpt === null ? "deck" : String(spinOpt)}
                            variant="secondary"
                            size="sm"
                            pressed={isActive}
                            onClick={() =>
                              safeDispatch({
                                type: "SET_WHEEL_OPTIONS",
                                maxSpins: spinOpt,
                              })
                            }
                          >
                            {spinOpt === null
                                ? formatMessage(t.lobby.wheelSpinsDeckOption, {
                                  count: deckCount,
                                })
                                : formatMessage(t.lobby.wheelSpinsOption, {
                                  count: spinOpt,
                            })}
                          </GameButton>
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
                      <GameButton
                        key={String(opt.shuffle)}
                        variant="secondary"
                        accent="emerald"
                        size="sm"
                        pressed={
                          (current.speakingShuffleEnabled ?? true) ===
                          opt.shuffle
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_SPEAKING_OPTIONS",
                            shuffleEnabled: opt.shuffle,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                        <GameButton
                          key={secOpt === null ? "none" : String(secOpt)}
                          variant="secondary"
                          accent="emerald"
                          size="sm"
                          pressed={isActive}
                          onClick={() =>
                            safeDispatch({
                              type: "SET_SPEAKING_OPTIONS",
                              timerSeconds: secOpt,
                            })
                          }
                        >
                          {secOpt === null ? t.lobby.noTimerBtn : `${secOpt}s`}
                        </GameButton>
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
                      <GameButton
                        key={String(opt.autoCheck)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.unjumbleAutoCheck ?? true) === opt.autoCheck
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_UNJUMBLE_OPTIONS",
                            autoCheck: opt.autoCheck,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                      <GameButton
                        key={String(opt.hintAllowed)}
                        variant="secondary"
                        size="sm"
                        pressed={
                          (current.unjumbleHintAllowed ?? true) ===
                          opt.hintAllowed
                        }
                        onClick={() =>
                          safeDispatch({
                            type: "SET_UNJUMBLE_OPTIONS",
                            hintAllowed: opt.hintAllowed,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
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
                  <GameButton
                    key={modeOpt.id}
                    variant="secondary"
                    size="sm"
                    pressed={current.turnMode === modeOpt.id}
                    onClick={() =>
                      safeDispatch({
                        type: "SET_TURN_MODE",
                        turnMode: modeOpt.id,
                      })
                    }
                  >
                    {modeOpt.label}
                  </GameButton>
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
                  {teamsHeading}
                </h2>
                {current.dynamic === "tug_of_war" ? (
                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                    {t.lobby.tugSidesBadge}
                  </span>
                ) : current.dynamic === "memory_game" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { count: 1, label: t.lobby.wholeClassBtn },
                      { count: 2, label: t.lobby.twoTeamsBtn },
                    ].map((opt) => (
                      <GameButton
                        key={opt.count}
                        variant="secondary"
                        size="sm"
                        pressed={current.teams.length === opt.count}
                        onClick={() =>
                          safeDispatch({
                            type: "SET_TEAM_COUNT",
                            count: opt.count,
                          })
                        }
                      >
                        {opt.label}
                      </GameButton>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {((current.dynamic === "gameshow_quiz" ||
                      current.dynamic === "open_the_box" ||
                      current.dynamic === "anagram" ||
                      current.dynamic === "speaking_cards" ||
                      current.dynamic === "unjumble" ||
                      current.dynamic === "spin_the_wheel")
                      ? [1, 2, 3, 4, 5, 6]
                      : [2, 3, 4, 5, 6]
                    ).map((count) => (
                      <GameButton
                        key={count}
                        variant="secondary"
                        size="sm"
                        aria-label={
                          count === 1
                            ? t.lobby.oneTeamAria
                            : formatMessage(t.lobby.nTeamsAria, { count })
                        }
                        pressed={current.teams.length === count}
                        onClick={() =>
                          safeDispatch({ type: "SET_TEAM_COUNT", count })
                        }
                        className="min-w-[44px]"
                      >
                        {count}
                      </GameButton>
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
                      <span className="shrink-0 rounded bg-slate-200 px-2 py-0.5 text-xs font-bold uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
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
                      className="h-11 w-11 shrink-0 cursor-pointer rounded border-0 bg-transparent p-1"
                    />
                    <Field
                      label={formatMessage(t.lobby.teamNameAria, { name: team.name })}
                      labelHidden
                      className="min-w-0 flex-1"
                    >
                      {(control) => (
                        <input
                          {...control}
                          type="text"
                          value={team.name}
                          onChange={(e) =>
                            safeDispatch({
                              type: "UPDATE_TEAM",
                              teamId: team.id,
                              name: e.target.value,
                              color: team.color,
                            })
                          }
                          className={`${control.className} font-semibold`}
                        />
                      )}
                    </Field>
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
          onBeforeCreate={() => !blockIfIncomplete()}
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
                  {question.prompt || t.lobby.previewNoPrompt}
                </p>
              </div>
            ))}
          </div>
        </section>

      <Dialog
        open={metadataDialogOpen}
        onClose={() => setMetadataDialogOpen(false)}
        title={t.lobby.editMetadataTitle}
        size="sm"
        footer={
          <GameButton
            variant="primary"
            onClick={() => setMetadataDialogOpen(false)}
          >
            {t.common.close}
          </GameButton>
        }
      >
        <div className="space-y-4">
          <Field label={t.drawer.deckTitleLabel}>
            {(control) => (
              <input
                {...control}
                type="text"
                maxLength={180}
                value={current.lessonTitle}
                onChange={(e) =>
                  safeDispatch({
                    type: "UPDATE_METADATA",
                    title: e.target.value,
                  })
                }
              />
            )}
          </Field>
          <Field label={t.drawer.deckSubjectLabel}>
            {(control) => (
              <>
                <input
                  {...control}
                  type="text"
                  maxLength={80}
                  list="lobby-subject-suggestions"
                  placeholder={t.launcher.scratchSubjectPlaceholder}
                  value={current.subject ?? ""}
                  onChange={(e) =>
                    safeDispatch({
                      type: "UPDATE_METADATA",
                      subject: e.target.value,
                    })
                  }
                />
                <datalist id="lobby-subject-suggestions">
                  {getSubjectSuggestions(locale).map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label={t.drawer.deckGradeLabel}>
            {(control) => (
              <select
                {...control}
                value={current.grade ?? ""}
                onChange={(e) =>
                  safeDispatch({
                    type: "UPDATE_METADATA",
                    grade: e.target.value,
                  })
                }
              >
                <option value="">{t.launcher.gradeNotInformed}</option>
                {GRADE_LEVELS.map((item) => (
                  <option key={item.id} value={item.value}>
                    {gradeOptionLabel(item, locale)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </Dialog>

      <QuestionReviewDrawer
        open={drawerOpen}
        questions={current.questions}
        deckMetadata={{
          title: current.lessonTitle,
          subject: current.subject,
          grade: current.grade,
        }}
        onUpdateDeckMetadata={(patch) =>
          safeDispatch({ type: "UPDATE_METADATA", ...patch })
        }
        dispatch={safeDispatch}
        onClose={() => {
          setDrawerOpen(false);
          setBlockedReason(null);
        }}
        blockedReason={
          blockedReason && getIncompleteQuestions(current.questions).length > 0
            ? blockedReason
            : null
        }
        canSaveDeck={Boolean(user?.uid)}
        onSaveDeck={handleSaveDeckToAccount}
        onRegenerateQuestion={handleRegenerateQuestionWithAi}
        onGenerateQuestionImage={handleGenerateQuestionImageWithAi}
        rasterAccess={drawerRasterAccess}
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
          // The preview opens by itself after the AI answers, so there is no
          // opener for the browser to give the focus back to.
          document.getElementById("translate-deck-btn")?.focus();
        }}
      />
    </PageShell>
  );
}

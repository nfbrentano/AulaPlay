"use client";

import {
  GRADE_LEVELS,
  gradeOptionLabel,
  loadLastGrade,
  saveLastGrade,
  gradeNotAdaptedWarning,
  parseGradeLevel,
} from "@/lib/grade-levels";
import {
  AI_TARGET_COUNT_OPTIONS,
  MAX_AI_TARGET_COUNT,
  MIN_AI_TARGET_COUNT,
  parseCustomAiTargetCount,
  type QuestionStyle,
} from "@lousa-viva/quiz-extractor";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  ConfirmDialog,
  DownloadIcon,
  EmptyState,
  ErrorState,
  Field,
  GameButton,
  LoadingState,
  PlayIcon,
  RotateCcwIcon,
  Spinner,
  PageShell,
} from "@/components/ui";
import {
  createEmptyTeacherPreferences,
  type GameDeck,
  type TeacherPreferences,
} from "@lousa-viva/contracts";
import {
  ActiveSchoolSelector,
  useActiveSchool,
} from "@/components/ActiveSchoolSelector";
import { useAuth } from "@/components/AuthProvider";
import { DraftGames } from "@/components/DraftGames";
import { StartFromScratch } from "@/components/StartFromScratch";
import { useLocale } from "@/components/LocaleProvider";
import { useDeckLibrary } from "@/components/DeckLibrary";
import { SavedDecksOrganizer } from "@/components/SavedDecksOrganizer";
import { TeacherPageHeader } from "@/components/TeacherPageHeader";
import { formatMessage } from "@/lib/i18n";
import {
  classifyUnifiedUploadFiles,
  compressImageFileToJpegDataUrl,
  extractClipboardFiles,
  filterSlideImageBatch,
  MAX_LAUNCHER_IMAGES,
  UNIFIED_UPLOAD_ACCEPT,
} from "@/lib/client-image-ingest";
import {
  buildApiUrl,
  ingestDeckClient,
  ingestDocumentFileClient,
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  ingestUnknownJsonClient,
  saveClientIngestWarning,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
  type ClientAiKey,
  type ClientIngestResult,
} from "@/lib/client-ingest";
import {
  getActiveAiKeyForTeacher,
  resolveActiveAiKeyForTeacher,
} from "@/lib/admin-firestore";
import {
  isPortableGameDeckShape,
  parseImportedGameDeckJson,
} from "@/lib/deck-portability";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { exportDeckAsPdf, exportDeckAsPptx } from "@/lib/deck-export";
import { hydrateMatchFromIngest, requestOpenEditor } from "@/lib/match-storage";
import {
  deleteLiveRoom,
  listTeacherActiveLiveRooms,
  type LiveRoomDoc,
} from "@/lib/live-room-firestore";
import {
  deleteTeacherDeck,
  listTeacherDecksPage,
  loadTeacherPreferences,
  saveTeacherDeck,
  saveTeacherPreferences,
  saveTeacherSession,
  type SavedTeacherDeck,
} from "@/lib/teacher-firestore";
import {
  commitPreferencesOptimistically,
  pruneDeletedDeckFromPreferences,
} from "@/lib/teacher-preferences";
import { toUserMessage } from "@/lib/user-message";

interface LauncherClientProps {
  simulatorEnabled: boolean;
}

interface SelectedSlideImage {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
}

type TargetCountOption = (typeof AI_TARGET_COUNT_OPTIONS)[number];
type TargetCountMode = TargetCountOption | "custom";

export function LauncherClient({ simulatorEnabled }: LauncherClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const activeSchool = useActiveSchool(user?.uid);
  const deckLibrary = useDeckLibrary(user?.uid);
  const { t, formatNumber, locale } = useLocale();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [recentDecks, setRecentDecks] = useState<SavedTeacherDeck[]>([]);
  const [decksCursor, setDecksCursor] =
    useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreDecks, setHasMoreDecks] = useState(false);
  const [loadingMoreDecks, setLoadingMoreDecks] = useState(false);
  const [loadingRecentDecks, setLoadingRecentDecks] = useState(false);
  const [preferences, setPreferences] = useState<TeacherPreferences>(() =>
    createEmptyTeacherPreferences(),
  );
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [roomToClose, setRoomToClose] = useState<string | null>(null);
  const [activeRooms, setActiveRooms] = useState<LiveRoomDoc[]>([]);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [savedLoadFailed, setSavedLoadFailed] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);

  const [textInput, setTextInput] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedImages, setSelectedImages] = useState<SelectedSlideImage[]>([]);
  const [targetCountMode, setTargetCountMode] = useState<TargetCountMode>(6);
  const [customTargetCount, setCustomTargetCount] = useState("");
  const parsedCustomTargetCount = parseCustomAiTargetCount(customTargetCount);
  const displayTargetCount =
    targetCountMode === "custom"
      ? (parsedCustomTargetCount ?? 6)
      : targetCountMode;
  const [grade, setGrade] = useState("");
  const [questionStyle, setQuestionStyle] =
    useState<QuestionStyle>("multiple_choice");
  const [imageStatusAnnouncement, setImageStatusAnnouncement] = useState("");
  const [imageRejectionError, setImageRejectionError] = useState<string | null>(
    null,
  );
  const [isDraggingImages, setIsDraggingImages] = useState(false);

  const [extensionDetailsOpen, setExtensionDetailsOpen] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const selectedImagesRef = useRef<SelectedSlideImage[]>([]);
  const preferencesRef = useRef<TeacherPreferences>(preferences);
  const prefsMutationSeqRef = useRef(0);

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  // Extension details stay closed by default on all screen sizes
  useEffect(() => {
    setExtensionDetailsOpen(false);
  }, []);

  useEffect(() => {
    selectedImagesRef.current = selectedImages;
  }, [selectedImages]);

  useEffect(() => {
    return () => {
      for (const item of selectedImagesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setRecentDecks([]);
      setDecksCursor(null);
      setHasMoreDecks(false);
      setPreferences(createEmptyTeacherPreferences());
      preferencesRef.current = createEmptyTeacherPreferences();
      setPreferencesError(null);
      setActiveRooms([]);
      setSavedLoadFailed(false);
      return;
    }
    let cancelled = false;
    setSavedLoadFailed(false);
    setLoadingRooms(true);
    setLoadingRecentDecks(true);
    void listTeacherDecksPage(user.uid)
      .then((page) => {
        if (!cancelled) {
          setRecentDecks(page.items);
          setDecksCursor(page.lastDoc);
          setHasMoreDecks(page.hasMore);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRecentDecks([]);
          setDecksCursor(null);
          setHasMoreDecks(false);
          setSavedLoadFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRecentDecks(false);
        }
      });

    void loadTeacherPreferences(user.uid)
      .then((loadedPrefs) => {
        if (!cancelled) {
          preferencesRef.current = loadedPrefs;
          setPreferences(loadedPrefs);
        }
      })
      .catch(() => {
        if (!cancelled) {
          const empty = createEmptyTeacherPreferences();
          preferencesRef.current = empty;
          setPreferences(empty);
        }
      });

    void listTeacherActiveLiveRooms(user.uid, 10)
      .then((rooms) => {
        if (!cancelled) {
          setActiveRooms(rooms);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActiveRooms([]);
          setSavedLoadFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRooms(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadCount, user?.uid]);

  function finishClientIngest(
    result: ClientIngestResult,
    source: "manual_import" | "vision_upload",
  ) {
    if (result.aiWarning) {
      saveClientIngestWarning(result.sessionId, result.aiWarning);
    }
    if (user?.uid) {
      void saveTeacherDeck(user.uid, result.gameDeck, source).catch(() => { });
      void saveTeacherSession(user.uid, result.publicSession, {
        status: "lobby",
      }).catch(() => { });
    }
    router.push(`/lobby/${result.sessionId}`);
  }

  useEffect(() => {
    setGrade(loadLastGrade());
  }, []);

  async function handleReopenSavedDeck(
    saved: SavedTeacherDeck,
    options?: { openEditor?: boolean },
  ) {
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage(formatMessage(t.launcher.msgReopening, { title: saved.title }));
    try {
      if (shouldUseClientSideIngest()) {
        const result = ingestDeckClient(saved.gameDeck, {
          source: "manual_import",
        });
        if (user?.uid) {
          void saveTeacherSession(user.uid, result.publicSession, {
            status: "lobby",
          }).catch(() => { });
        }
        if (options?.openEditor) requestOpenEditor(result.sessionId);
        router.push(`/lobby/${result.sessionId}`);
        return;
      }

      const response = await fetch(buildApiUrl("/api/sessions/from-deck"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameDeck: saved.gameDeck }),
      });
      const data = (await response.json()) as {
        sessionId?: string;
        gameDeck?: GameDeck;
        message?: string;
      };
      if (!response.ok || !data.sessionId) {
        setIngestError(
          toUserMessage(data.message, t.launcher.errReopen, locale),
        );
        setIsLoading(false);
        return;
      }
      if (data.gameDeck) {
        hydrateMatchFromIngest({
          sessionId: data.sessionId,
          gameDeck: data.gameDeck,
          source: "manual_import",
        });
      }
      if (options?.openEditor) requestOpenEditor(data.sessionId);
      router.push(`/lobby/${data.sessionId}`);
    } catch {
      setIngestError(t.launcher.errReopen);
      setIsLoading(false);
    }
  }

  async function handleLoadMoreDecks() {
    if (!user?.uid || !decksCursor || loadingMoreDecks) return;
    setLoadingMoreDecks(true);
    try {
      const page = await listTeacherDecksPage(user.uid, {
        cursor: decksCursor,
      });
      setRecentDecks((prev) => {
        const seen = new Set(prev.map((item) => item.deckId));
        return [...prev, ...page.items.filter((item) => !seen.has(item.deckId))];
      });
      setDecksCursor(page.lastDoc);
      setHasMoreDecks(page.hasMore);
    } catch {
      setIngestError(t.decks.errLoadMore);
    } finally {
      setLoadingMoreDecks(false);
    }
  }

  async function handleDuplicateSavedDeck(saved: SavedTeacherDeck) {
    if (!user?.uid) return;
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage(t.decks.duplicatingMsg);
    try {
      const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const copyTitle = `${saved.title} (${t.decks.copyTag})`.slice(0, 180);
      const copyDeck: GameDeck = {
        ...saved.gameDeck,
        deckId: `deck_${suffix}`,
        lessonId: `lsn_${suffix}`,
        contentHash: `dup_${suffix}`,
        title: copyTitle,
        createdAt: new Date().toISOString(),
      };
      await saveTeacherDeck(user.uid, copyDeck, saved.source);
      setRecentDecks((prev) => [
        {
          deckId: copyDeck.deckId,
          title: copyDeck.title,
          subject: copyDeck.metadata.subject ?? null,
          grade: copyDeck.metadata.grade ?? null,
          questionCount: copyDeck.questions.length,
          source: saved.source,
          gameDeck: copyDeck,
          updatedAtIso: copyDeck.createdAt,
        },
        ...prev,
      ]);
    } catch (err) {
      setIngestError(toUserMessage(err, t.decks.errDuplicate, locale));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDownloadSavedDeck(
    saved: SavedTeacherDeck,
    format: "pptx" | "pdf",
  ) {
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage(
      format === "pptx" ? t.lobby.exportingPptx : t.lobby.exportingPdf,
    );
    try {
      if (format === "pptx") {
        await exportDeckAsPptx(saved.gameDeck, saved.title);
      } else {
        await exportDeckAsPdf(saved.gameDeck, saved.title);
      }
    } catch (err) {
      setIngestError(toUserMessage(err, t.decks.errExport, locale));
    } finally {
      setIsLoading(false);
    }
  }

  async function handleApplyPreferences(
    nextPreferences: TeacherPreferences,
    errorFallback: string,
  ): Promise<boolean> {
    if (!user?.uid) return false;
    const uid = user.uid;
    const previous = preferencesRef.current;
    const seq = ++prefsMutationSeqRef.current;
    setPreferencesError(null);

    return commitPreferencesOptimistically({
      previous,
      next: nextPreferences,
      applyLocal: (prefs) => {
        preferencesRef.current = prefs;
        setPreferences(prefs);
      },
      persist: (prefs) => saveTeacherPreferences(uid, prefs),
      onError: (msg) => setPreferencesError(msg),
      isLatestMutation: () => prefsMutationSeqRef.current === seq,
      errorMessage: errorFallback,
    });
  }

  function handleCloseRoom(pin: string) {
    setRoomError(null);
    void deleteLiveRoom(pin)
      .then(() => {
        setActiveRooms((prev) => prev.filter((r) => r.pin !== pin));
      })
      // The room stays listed so that the teacher can try again.
      .catch(() => setRoomError(t.liveRoom.closeRoomError));
  }

  async function handleDeleteSavedDeck(deckId: string) {
    if (!user?.uid) return;
    try {
      await deleteTeacherDeck(user.uid, deckId);
      setRecentDecks((prev) => prev.filter((item) => item.deckId !== deckId));
      const pruned = pruneDeletedDeckFromPreferences(
        preferencesRef.current,
        deckId,
      );
      if (pruned.changed) {
        void handleApplyPreferences(
          pruned.next,
          t.decks.errCleanup,
        );
      }
    } catch {
      setIngestError(t.decks.errDelete);
    }
  }

  const appendSlideImages = useCallback(
    (incomingFiles: File[], sourceLabel: "selecionada" | "colada") => {
      if (incomingFiles.length === 0) return;

      const currentCount = selectedImagesRef.current.length;
      const { accepted, rejectedMessages, truncatedCount } =
        filterSlideImageBatch(incomingFiles, currentCount, MAX_LAUNCHER_IMAGES);

      if (rejectedMessages.length > 0) {
        setImageRejectionError(rejectedMessages.join(" "));
      } else {
        setImageRejectionError(null);
      }

      if (accepted.length === 0) {
        if (truncatedCount > 0) {
          setImageRejectionError(
            `Limite máximo de ${MAX_LAUNCHER_IMAGES} imagens atingido.`,
          );
        }
        return;
      }

      const newItems: SelectedSlideImage[] = accepted.map((file, idx) => ({
        id: `img_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        name:
          file.name?.trim() ||
          `slide-${currentCount + idx + 1}.${file.type === "image/webp" ? "webp" : file.type === "image/jpeg" ? "jpg" : "png"}`,
        previewUrl: URL.createObjectURL(file),
      }));

      setSelectedFile(null);
      if (uploadInputRef.current) {
        uploadInputRef.current.value = "";
      }
      setIngestError(null);

      const nextTotal = currentCount + newItems.length;
      setSelectedImages((prev) => [...prev, ...newItems]);

      const pluralVerb =
        newItems.length === 1
          ? `1 imagem ${sourceLabel}`
          : `${newItems.length} imagens ${sourceLabel}s`;
      const truncationHint =
        truncatedCount > 0
          ? ` (${truncatedCount} ignorada(s) pelo limite de ${MAX_LAUNCHER_IMAGES}).`
          : ".";
      setImageStatusAnnouncement(
        `${pluralVerb}. Total na fila: ${nextTotal}/${MAX_LAUNCHER_IMAGES}${truncationHint}`,
      );
    },
    [],
  );

  // Global paste listener for Ctrl+V / Cmd+V screenshots/image files anywhere on the Launcher
  useEffect(() => {
    const onWindowPaste = (event: globalThis.ClipboardEvent) => {
      const files = extractClipboardFiles(event.clipboardData);
      if (files.length === 0) {
        return;
      }
      event.preventDefault();
      appendSlideImages(files, "colada");
    };

    window.addEventListener("paste", onWindowPaste);
    return () => {
      window.removeEventListener("paste", onWindowPaste);
    };
  }, [appendSlideImages]);

  function handleUnifiedUpload(
    incomingFiles: File[],
    sourceLabel: "selecionada" | "colada",
  ) {
    if (incomingFiles.length === 0) return;

    const result = classifyUnifiedUploadFiles(incomingFiles);
    const warnings: string[] = [];

    if (result.rejectedNames.length > 0) {
      warnings.push(
        formatMessage(t.launcher.uploadUnsupportedError, {
          names: result.rejectedNames.join(", "),
        }),
      );
    }

    if (result.kind === "document" && result.document) {
      if (selectedImagesRef.current.length > 0) {
        for (const item of selectedImagesRef.current) {
          URL.revokeObjectURL(item.previewUrl);
        }
        setSelectedImages([]);
      }
      setSelectedFile(result.document);
      setIngestError(null);
      if (result.mixedWarning) {
        warnings.push(
          formatMessage(t.launcher.uploadMixedWarning, {
            name: result.document.name,
          }),
        );
      }
      if (result.extraDocumentsCount > 0) {
        warnings.push(
          formatMessage(t.launcher.uploadExtraDocsWarning, {
            count: result.extraDocumentsCount,
          }),
        );
      }
      setImageRejectionError(warnings.length > 0 ? warnings.join(" ") : null);
      setImageStatusAnnouncement(
        formatMessage(t.launcher.uploadFileSelectedStatus, {
          name: result.document.name,
        }),
      );
      return;
    }

    if (result.kind === "images") {
      appendSlideImages(result.images, sourceLabel);
      if (warnings.length > 0) {
        setImageRejectionError((prev) =>
          [prev, ...warnings].filter(Boolean).join(" "),
        );
      }
      return;
    }

    if (warnings.length > 0) {
      setImageRejectionError(warnings.join(" "));
    }
  }

  function handleUnifiedFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    handleUnifiedUpload(files, "selecionada");
    event.target.value = "";
  }

  function handleImageDropZonePaste(event: ClipboardEvent<HTMLDivElement>) {
    const files = extractClipboardFiles(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    appendSlideImages(files, "colada");
  }

  function handleImageDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingImages(true);
  }

  function handleImageDragLeave() {
    setIsDraggingImages(false);
  }

  function handleImageDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingImages(false);
    const files = event.dataTransfer?.files
      ? Array.from(event.dataTransfer.files)
      : [];
    handleUnifiedUpload(files, "selecionada");
  }

  function handleRemoveImage(imageId: string) {
    setSelectedImages((prev) => {
      const target = prev.find((item) => item.id === imageId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((item) => item.id !== imageId);
      setImageStatusAnnouncement(
        next.length > 0
          ? `Imagem removida. Restam ${next.length}/${MAX_LAUNCHER_IMAGES} slides.`
          : "Todas as imagens de slides foram removidas.",
      );
      return next;
    });
  }

  function handleClearAllImages() {
    for (const item of selectedImages) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setSelectedImages([]);
    setImageRejectionError(null);
    setImageStatusAnnouncement("Fila de imagens limpa.");
  }

  async function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIngestError(null);
    setImageRejectionError(null);

    if (targetCountMode === "custom" && parsedCustomTargetCount === null) {
      setIngestError(
        formatMessage(t.launcher.questionCountCustomError, {
          min: MIN_AI_TARGET_COUNT,
          max: MAX_AI_TARGET_COUNT,
        }),
      );
      return;
    }

    const targetCount =
      targetCountMode === "custom"
        ? parsedCustomTargetCount!
        : targetCountMode;
    const capturedSchoolId = activeSchool.schoolId;
    setIsLoading(true);

    try {
      const runVisionWithFirestoreKey = async (aiKey: ClientAiKey) => {
        setLoadingMessage(
          `Comprimindo ${selectedImages.length} imagem(ns) de slides...`,
        );
        const compressedImages: Array<{ dataUrl: string }> = [];
        for (const item of selectedImages) {
          const dataUrl = await compressImageFileToJpegDataUrl(item.file);
          compressedImages.push({ dataUrl });
        }

        setLoadingMessage(
          `Lendo slides e gerando ${targetCount} perguntas...`,
        );
        const visionResult = await ingestSlideImagesWithKeyClient(
          compressedImages,
          {
            apiKey: aiKey.apiKey,
            model: aiKey.model,
            provider: aiKey.provider,
            keyId: aiKey.keyId,
            scopeType: aiKey.scopeType,
            schoolId: aiKey.schoolId,
            teacherUid: user?.uid,
            targetCount,
            titleOverride: lessonTitle.trim() || undefined,
            grade: grade || undefined,
            questionStyle,
          },
        );
        finishClientIngest(visionResult, "vision_upload");
      };

      if (shouldUseClientSideIngest()) {
        const keyResolution = user?.uid
          ? await resolveActiveAiKeyForTeacher(user.uid, {
              schoolId: capturedSchoolId,
            })
          : { status: "missing_key" as const };
        const aiKey = keyResolution.status === "ok" ? keyResolution.key : null;

        if (selectedImages.length > 0) {
          if (keyResolution.status === "missing_school_key") {
            setIngestError(
              formatMessage(t.errors.missingSchoolAiKey, {
                school: keyResolution.schoolName,
              }),
            );
            setIsLoading(false);
            return;
          }
          if (!aiKey) {
            setIngestError(STATIC_VISION_GUIDANCE_MESSAGE);
            setIsLoading(false);
            return;
          }

          await runVisionWithFirestoreKey(aiKey);
          return;
        }

        let clientResult: ClientIngestResult;
        if (selectedFile) {
          setLoadingMessage(t.launcher.msgExtracting);
          clientResult = await ingestDocumentFileClient(selectedFile, {
            targetCount,
            grade: grade || undefined,
            questionStyle,
            titleOverride: lessonTitle.trim() || undefined,
            aiKey,
            usageContext: user?.uid
              ? { teacherUid: user.uid, usageType: "import_file" }
              : undefined,
            onProgress: setLoadingMessage,
          });
        } else {
          setLoadingMessage(t.launcher.msgExtracting);
          const trimmed = textInput.trim();
          if (!trimmed) {
            setIngestError(t.launcher.errNoTextOrFile);
            setIsLoading(false);
            return;
          }
          if (trimmed.startsWith("{")) {
            let parsedJson: unknown;
            try {
              parsedJson = JSON.parse(trimmed);
            } catch {
              setIngestError(t.launcher.errMalformedJson);
              setIsLoading(false);
              return;
            }
            clientResult = await ingestUnknownJsonClient(parsedJson, {
              targetCount,
              grade: grade || undefined,
              questionStyle,
              titleOverride: lessonTitle.trim() || undefined,
              source: "manual_import",
              aiKey,
              usageContext: user?.uid
                ? { teacherUid: user.uid, usageType: "import_text" }
                : undefined,
              onProgress: setLoadingMessage,
            });
          } else {
            clientResult = await ingestPlainTextClient(trimmed, {
              targetCount,
              grade: grade || undefined,
              questionStyle,
              titleOverride: lessonTitle.trim() || undefined,
              aiKey,
              usageContext: user?.uid
                ? { teacherUid: user.uid, usageType: "import_text" }
                : undefined,
              onProgress: setLoadingMessage,
            });
          }
        }

        if (
          keyResolution.status === "missing_school_key" &&
          clientResult.gameDeck.metadata.extractionMode === "deterministic" &&
          clientResult.gameDeck.questions.length < targetCount
        ) {
          const schoolWarn = formatMessage(t.errors.missingSchoolAiKey, {
            school: keyResolution.schoolName,
          });
          clientResult = {
            ...clientResult,
            aiWarning: [clientResult.aiWarning, schoolWarn]
              .filter(Boolean)
              .join(" "),
          };
        }

        finishClientIngest(clientResult, "manual_import");
        return;
      }

      let response: Response;
      let reopenedDeckWarning: string | undefined;

      if (selectedImages.length > 0) {
        const aiKey = user?.uid
          ? await getActiveAiKeyForTeacher(user.uid, {
              schoolId: capturedSchoolId,
            })
          : null;
        if (aiKey) {
          await runVisionWithFirestoreKey(aiKey);
          return;
        }

        setLoadingMessage(
          formatMessage(t.launcher.msgCompressing, {
            count: selectedImages.length,
          }),
        );
        const compressedImages: Array<{ dataUrl: string }> = [];
        for (const item of selectedImages) {
          const dataUrl = await compressImageFileToJpegDataUrl(item.file);
          compressedImages.push({ dataUrl });
        }

        setLoadingMessage(
          formatMessage(t.launcher.msgReadingVision, { count: targetCount }),
        );
        response = await fetch(buildApiUrl("/api/ingest/vision"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(lessonTitle.trim() ? { title: lessonTitle.trim() } : {}),
            targetCount,
            questionStyle,
            ...(grade ? { grade } : {}),
            images: compressedImages,
          }),
        });
      } else if (selectedFile) {
        setLoadingMessage(t.launcher.msgExtracting);
        const formData = new FormData();
        formData.set("file", selectedFile);
        formData.set("targetCount", String(targetCount));
        if (grade) {
          formData.set("grade", grade);
        }
        formData.set("questionStyle", questionStyle);
        if (lessonTitle.trim()) {
          formData.set("title", lessonTitle.trim());
        }
        response = await fetch(buildApiUrl("/api/ingest/document"), {
          method: "POST",
          body: formData,
        });
      } else {
        setLoadingMessage(t.launcher.msgExtracting);
        const trimmed = textInput.trim();
        if (!trimmed) {
          setIngestError(t.launcher.errNoInput);
          setIsLoading(false);
          return;
        }

        if (trimmed.startsWith("{")) {
          let parsedJson: unknown;
          try {
            parsedJson = JSON.parse(trimmed);
          } catch {
            setIngestError(t.launcher.errMalformedJson);
            setIsLoading(false);
            return;
          }
          if (isPortableGameDeckShape(parsedJson)) {
            const deckResult = parseImportedGameDeckJson(parsedJson);
            if (!deckResult.ok) {
              setIngestError(deckResult.error);
              setIsLoading(false);
              return;
            }
            const chosen = parseGradeLevel(grade);
            reopenedDeckWarning = chosen ? gradeNotAdaptedWarning(chosen) : undefined;
            response = await fetch(buildApiUrl("/api/sessions/from-deck"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                gameDeck: chosen
                  ? {
                      ...deckResult.gameDeck,
                      metadata: { ...deckResult.gameDeck.metadata, grade: chosen.value },
                    }
                  : deckResult.gameDeck,
              }),
            });
          } else {
            response = await fetch(
              buildApiUrl(
                `/api/ingest/payload?${new URLSearchParams({
                  targetCount: String(targetCount),
                  questionStyle,
                  ...(grade ? { grade } : {}),
                })}`,
              ),
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(parsedJson),
              },
            );
          }
        } else {
          response = await fetch(buildApiUrl("/api/ingest/document"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: trimmed,
              targetCount,
              questionStyle,
              ...(grade ? { grade } : {}),
              ...(lessonTitle.trim() ? { title: lessonTitle.trim() } : {}),
            }),
          });
        }
      }

      const data = (await response.json()) as {
        sessionId?: string;
        gameDeck?: GameDeck;
        message?: string;
        warning?: string;
      };
      if (!response.ok || !data.sessionId) {
        setIngestError(toUserMessage(data.message, t.launcher.errImportFailed, locale));
        setIsLoading(false);
        return;
      }

      if (data.gameDeck) {
        hydrateMatchFromIngest({
          sessionId: data.sessionId,
          gameDeck: data.gameDeck,
          source: "manual_import",
        });
        if (user?.uid) {
          void saveTeacherDeck(
            user.uid,
            data.gameDeck,
            selectedImages.length > 0 ? "vision_upload" : "manual_import",
          ).catch(() => { });
        }
      }

      const warning = data.warning ?? reopenedDeckWarning;
      if (warning) {
        saveClientIngestWarning(data.sessionId, warning);
      }
      router.push(`/lobby/${data.sessionId}`);
    } catch (err) {
      setIngestError(
        toUserMessage(
          err,
          shouldUseClientSideIngest()
            ? t.launcher.errImportFailed
            : t.launcher.errNetwork,
          locale,
        ),
      );
      setIsLoading(false);
    }
  }

  return (
    <PageShell>
      <TeacherPageHeader
        className="mb-5 sm:mb-8"
        title={t.launcher.heroTitle}
        subtitle={t.launcher.heroSubtitle}
      />

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 flex items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-900 dark:bg-indigo-950/50"
        >
          <Spinner />
          <div className="flex-1">
            <p className="font-semibold text-indigo-950 dark:text-indigo-100">{loadingMessage}</p>
          </div>
        </div>
      )}

      {ingestError && (
        <div
          role="alert"
          className="mb-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          <strong className="font-semibold">{t.launcher.errorPrefix} </strong>
          {ingestError}
        </div>
      )}

      <DraftGames />
      <StartFromScratch />

      <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Importar Aula (protagonista) */}
        <section
          aria-labelledby="import-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
            <h2 id="import-heading" className="scroll-mt-6 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              {t.launcher.section1Title}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {formatMessage(t.launcher.section1Subtitle, {
                max: MAX_LAUNCHER_IMAGES,
              })}
            </p>

            <form
              onSubmit={handleImportSubmit}
              aria-labelledby="import-heading"
              className="mt-5 space-y-4"
            >
              <ActiveSchoolSelector
                state={activeSchool}
                id="launcher-active-school"
              />
              {/* Upload e Colagem direta de Imagens de Slides (RF02 + RNF01 + RNF02) */}
              <div
                onPaste={handleImageDropZonePaste}
                onDragOver={handleImageDragOver}
                onDragLeave={handleImageDragLeave}
                onDrop={handleImageDrop}
                className={`rounded-xl border-2 border-dashed p-4 transition ${isDraggingImages
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
                  : "border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40"
                  }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <label
                      htmlFor="lesson-file"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {t.launcher.uploadLabel}
                    </label>
                    <p
                      id="lesson-file-hint"
                      className="mt-0.5 text-xs text-slate-600 dark:text-slate-400"
                    >
                      {formatMessage(t.launcher.uploadHintMobile, {
                        max: MAX_LAUNCHER_IMAGES,
                      })}
                      <span className="pointer-fine-only">
                        {" "}
                        {t.launcher.imagesHintDesktopPrefix}{" "}
                        <kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          Ctrl+V
                        </kbd>{" "}
                        /{" "}
                        <kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          Cmd+V
                        </kbd>{" "}
                        {t.launcher.imagesHintDesktopSuffix}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap shrink-0 items-center gap-2">
                    <input
                      ref={uploadInputRef}
                      id="lesson-file"
                      name="file"
                      type="file"
                      accept={UNIFIED_UPLOAD_ACCEPT}
                      multiple
                      aria-describedby="lesson-file-hint"
                      onChange={handleUnifiedFileChange}
                      className="sr-only"
                    />
                    <GameButton
                      variant="secondary"
                      accent="indigo"
                      size="sm"
                      disabled={isLoading}
                      onClick={() => uploadInputRef.current?.click()}
                    >
                      {selectedImages.length > 0
                        ? formatMessage(t.launcher.uploadAddImagesBtn, {
                            count: selectedImages.length,
                            max: MAX_LAUNCHER_IMAGES,
                          })
                        : t.launcher.uploadBtn}
                    </GameButton>
                    {selectedImages.length > 0 && (
                      <GameButton
                        variant="secondary"
                        size="sm"
                        disabled={isLoading}
                        onClick={handleClearAllImages}
                      >
                        {t.common.clear}
                      </GameButton>
                    )}
                  </div>
                </div>

                {imageRejectionError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
                  >
                    {imageRejectionError}
                  </div>
                )}

                <div
                  role="status"
                  aria-live="polite"
                  className={
                    imageStatusAnnouncement
                      ? "mt-2 text-xs font-medium text-indigo-800 dark:text-indigo-300"
                      : "visually-hidden"
                  }
                >
                  {imageStatusAnnouncement}
                </div>

                {selectedImages.length > 0 && (
                  <ul
                    role="list"
                    className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                  >
                    {selectedImages.map((img, idx) => (
                      <li
                        key={img.id}
                        className="relative overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.previewUrl}
                          alt={`Slide ${idx + 1}: ${img.name}`}
                          className="h-20 w-full rounded object-cover bg-slate-100 dark:bg-slate-800"
                        />
                        <div className="mt-1.5 flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {formatMessage(t.launcher.slideLabel, {
                              num: idx + 1,
                            })}
                          </span>
                          <GameButton
                            variant="danger"
                            size="sm"
                            onClick={() => handleRemoveImage(img.id)}
                            aria-label={formatMessage(
                              t.launcher.removeSlideAria,
                              { num: idx + 1, name: img.name },
                            )}
                            className="px-2.5 text-xs"
                          >
                            {t.common.remove}
                          </GameButton>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {selectedFile && selectedImages.length === 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <span className="min-w-0 truncate text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {selectedFile.name}
                    </span>
                    <GameButton
                      variant="danger"
                      size="sm"
                      disabled={isLoading}
                      onClick={() => {
                        setSelectedFile(null);
                        setImageRejectionError(null);
                        setImageStatusAnnouncement(
                          t.launcher.uploadFileRemovedStatus,
                        );
                        if (uploadInputRef.current) {
                          uploadInputRef.current.value = "";
                        }
                      }}
                    >
                      {t.common.remove}
                    </GameButton>
                  </div>
                )}
              </div>

              <Field id="lesson-title" label={t.launcher.titleOptionalLabel}>
                {(control) => (
                  <input
                    {...control}
                    name="title"
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder={t.launcher.titlePlaceholder}
                  />
                )}
              </Field>

              <Field
                id="lesson-grade"
                label={t.launcher.gradeLabel}
                hint={t.launcher.gradeHint}
              >
                {(control) => (
                  <select
                    {...control}
                    name="grade"
                    value={grade}
                    onChange={(e) => {
                      setGrade(e.target.value);
                      saveLastGrade(e.target.value);
                    }}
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

              <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  {t.launcher.questionStyleLegend}
                </legend>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {(
                    [
                      ["multiple_choice", t.launcher.styleMultipleChoice],
                      ["true_false", t.launcher.styleTrueFalse],
                      ["mixed", t.launcher.styleMixed],
                    ] as const
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${questionStyle === value
                        ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                    >
                      <input
                        type="radio"
                        name="questionStyle"
                        value={value}
                        checked={questionStyle === value}
                        onChange={() => setQuestionStyle(value)}
                        className="accent-indigo-600"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {/* Seletor de quantidade de questões (IA) — radio buttons acessíveis (RF04 + RNF01) */}
              <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                  {t.launcher.questionCountLegend}
                </legend>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {AI_TARGET_COUNT_OPTIONS.map((qty) => {
                    const radioId = `target-count-${qty}`;
                    const isSelected = targetCountMode === qty;
                    return (
                      <label
                        key={qty}
                        htmlFor={radioId}
                        className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${isSelected
                          ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                      >
                        <input
                          id={radioId}
                          type="radio"
                          name="targetCount"
                          value={qty}
                          checked={isSelected}
                          onChange={() => setTargetCountMode(qty)}
                          className="accent-indigo-600"
                        />
                        <span>
                          {formatMessage(t.launcher.questionCountOption, { qty })}
                          {qty === 6 ? t.launcher.questionCountDefaultSuffix : ""}
                        </span>
                      </label>
                    );
                  })}
                  <label
                    htmlFor="target-count-custom"
                    className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${targetCountMode === "custom"
                      ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-500 dark:bg-indigo-950/70 dark:text-indigo-200"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                  >
                    <input
                      id="target-count-custom"
                      type="radio"
                      name="targetCount"
                      value="custom"
                      checked={targetCountMode === "custom"}
                      onChange={() => setTargetCountMode("custom")}
                      className="accent-indigo-600"
                    />
                    <span>{t.launcher.questionCountCustomOption}</span>
                  </label>
                </div>
                {targetCountMode === "custom" && (
                  <Field
                    id="target-count-custom-input"
                    label={formatMessage(
                      t.launcher.questionCountCustomInputLabel,
                      {
                        min: MIN_AI_TARGET_COUNT,
                        max: MAX_AI_TARGET_COUNT,
                      },
                    )}
                    hint={formatMessage(t.launcher.questionCountCustomHint, {
                      min: MIN_AI_TARGET_COUNT,
                      max: MAX_AI_TARGET_COUNT,
                    })}
                    className="mt-2.5 max-w-[16rem]"
                  >
                    {(control) => (
                      <input
                        {...control}
                        type="number"
                        inputMode="numeric"
                        min={MIN_AI_TARGET_COUNT}
                        max={MAX_AI_TARGET_COUNT}
                        step={1}
                        value={customTargetCount}
                        placeholder={t.launcher.questionCountCustomPlaceholder}
                        onChange={(e) => setCustomTargetCount(e.target.value)}
                      />
                    )}
                  </Field>
                )}
              </fieldset>

              <Field id="lesson-text" label={t.launcher.pasteLabel}>
                {(control) => (
                  <textarea
                    {...control}
                    name="text"
                    rows={4}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t.launcher.pastePlaceholder}
                  />
                )}
              </Field>

              <div>
                {selectedImages.length > 0 ? (
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {formatMessage(t.launcher.imagesReadyStatus, {
                      count: selectedImages.length,
                      target: displayTargetCount,
                    })}
                  </span>
                ) : selectedFile ? (
                  <GameButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedFile(null);
                      if (uploadInputRef.current) uploadInputRef.current.value = "";
                    }}
                  >
                    {formatMessage(t.launcher.removeFileBtn, {
                      name: selectedFile.name,
                    })}
                  </GameButton>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t.launcher.uploadLimitsHint}
                  </span>
                )}
              </div>

              <div className="sticky bottom-0 z-10 -mx-4 flex justify-start rounded-b-2xl border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
                <GameButton
                  type="submit"
                  variant="primary"
                  loading={isLoading}
                  leftIcon={<PlayIcon />}
                  className="w-full sm:w-auto"
                >
                  {t.launcher.submitBtn}
                </GameButton>
              </div>
            </form>
          </section>

        <div className="min-w-0 space-y-6 sm:space-y-8">
          {roomError && (
            <p role="alert" className="mb-3 text-sm font-medium text-red-700 dark:text-red-300">
              {roomError}
            </p>
          )}
          {user && activeRooms.length > 0 ? (
            <section className="rounded-2xl border border-indigo-200 bg-white p-4 sm:p-6 shadow-sm dark:border-indigo-900/70 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {formatMessage(t.launcher.activeRoomsTitle, {
                      count: activeRooms.length,
                    })}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {t.launcher.activeRoomsSubtitle}
                  </p>
                </div>
              </div>
              <ul role="list" className="mt-3 space-y-2">
                {activeRooms.map((room) => (
                  <li
                    key={room.pin}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 font-mono text-xs font-black text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200">
                          PIN {room.pin}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          {formatMessage(t.launcher.activeRoomsPlayers, {
                            count: formatNumber(room.playerCount),
                          })}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {room.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <GameButton
                        variant="primary"
                        size="sm"
                        href={`/play/${room.sessionId || "session"}?livePin=${room.pin}`}
                      >
                        {t.launcher.openRoomBtn}
                      </GameButton>
                      <GameButton
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setRoomToClose(room.pin);
                        }}
                      >
                        {t.launcher.closeRoomBtn}
                      </GameButton>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : loadingRooms ? (
            <LoadingState label={t.launcher.loadingRooms} />
          ) : savedLoadFailed ? (
            <ErrorState
              title={t.launcher.savedLoadError}
              description={t.errors.checkConnection}
              actions={
                <GameButton
                  variant="secondary"
                  leftIcon={<RotateCcwIcon />}
                  onClick={() => setReloadCount((count) => count + 1)}
                >
                  {t.common.retry}
                </GameButton>
              }
            />
          ) : (
            <EmptyState
              title={t.launcher.emptyRoomsTitle}
              description={t.launcher.emptyRoomsHint}
            />
          )}

          {user &&
            (loadingRecentDecks ||
              recentDecks.length > 0 ||
              preferences.folders.length > 0) ? (
              <SavedDecksOrganizer
                decks={recentDecks}
                loadingDecks={loadingRecentDecks}
                isLoading={isLoading}
                hasMoreDecks={hasMoreDecks}
                loadingMoreDecks={loadingMoreDecks}
                onLoadMoreDecks={() => void handleLoadMoreDecks()}
                preferences={preferences}
                preferencesError={preferencesError}
                onSetPreferencesError={setPreferencesError}
                onApplyPreferences={handleApplyPreferences}
                onReopenDeck={(saved) => void handleReopenSavedDeck(saved)}
                onEditDeck={(saved) =>
                  void handleReopenSavedDeck(saved, { openEditor: true })
                }
                onDuplicateDeck={(saved) => void handleDuplicateSavedDeck(saved)}
                onDownloadDeck={(saved, format) =>
                  void handleDownloadSavedDeck(saved, format)
                }
                onDeleteDeck={(deckId) => void handleDeleteSavedDeck(deckId)}
                renderDeckExtra={deckLibrary.renderDeckExtra}
              />
            ) : savedLoadFailed ? null : (
            <EmptyState
              title={t.launcher.emptyDecksTitle}
              description={t.launcher.emptyDecksHint}
              actions={
                <GameButton variant="secondary" href="#import-heading">
                  {t.launcher.heroImportCta}
                </GameButton>
              }
            />
          )}

        {/* Conectar Slides do Navegador — secundário, recolhido por padrão */}
        <section
          aria-labelledby="extension-heading"
          className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <details
            open={extensionDetailsOpen}
            onToggle={(e) => setExtensionDetailsOpen(e.currentTarget.open)}
            className="group rounded-2xl"
          >
            <summary className="touch-target flex min-h-[44px] w-full cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-6 text-left">
              <h2
                id="extension-heading"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {t.launcher.extensionSummary}
              </h2>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 dark:text-slate-400"
              >
                <path d="m6 8 4 4 4-4" />
              </svg>
            </summary>

            <div className="border-t border-slate-200 px-4 pb-4 pt-3 sm:px-6 sm:pb-6 dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.launcher.section2Subtitle}
              </p>

              <p className="mt-2 text-xs text-slate-700 lg:hidden dark:text-slate-300">
                {t.launcher.extensionMobileNote}
              </p>

              <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/40">
                <span className="inline-block rounded bg-primary px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-on-primary">
                  {t.launcher.extensionBadge}
                </span>
                <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  <li>{t.launcher.extensionStep1}</li>
                  <li>{t.launcher.extensionStep2}</li>
                  <li>{t.launcher.extensionStep3}</li>
                </ol>
                <GameButton
                  variant="secondary"
                  accent="indigo"
                  size="sm"
                  href="/downloads/stacy-lousa-extension.zip"
                  download="aulaplay-extension.zip"
                  leftIcon={<DownloadIcon />}
                  className="mt-3 w-full"
                >
                  {t.launcher.extensionDownloadBtn}
                </GameButton>
              </div>
            </div>
          </details>
        </section>

        </div>

        {simulatorEnabled && (
          <footer
            aria-label={t.launcher.devAreaLabel}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed lg:col-span-2 border-slate-300 bg-slate-100/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/60"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              {t.launcher.devAreaLabel}
            </span>
            <GameButton
              variant="ghost"
              size="sm"
              href="/dev/stacy-simulator"
            >
              {t.launcher.simulatorBtn}
            </GameButton>
          </footer>
        )}
      </div>
      <ConfirmDialog
        open={roomToClose !== null}
        title={formatMessage(t.confirm.closeRoomTitle, {
          pin: roomToClose ?? "",
        })}
        confirmLabel={t.confirm.closeRoomAction}
        cancelLabel={t.confirm.keepRoom}
        onCancel={() => setRoomToClose(null)}
        onConfirm={() => {
          if (roomToClose) handleCloseRoom(roomToClose);
          setRoomToClose(null);
        }}
      >
        {t.confirm.closeRoomBody}
      </ConfirmDialog>
      {deckLibrary.dialog}
    </PageShell>
  );
}

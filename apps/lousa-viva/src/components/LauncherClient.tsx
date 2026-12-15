"use client";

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
import type { GameDeck } from "@lousa-viva/contracts";
import {
  buildBookmarkletCode,
  buildBookmarkletHref,
} from "@lousa-viva/stacy-connector";
import { DEMO_LESSONS, type DemoLessonEntry } from "@/data/demo-lessons";
import { useAuth } from "@/components/AuthProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserMenu } from "@/components/UserMenu";
import {
  compressImageFileToJpegDataUrl,
  extractClipboardFiles,
  filterSlideImageBatch,
  MAX_LAUNCHER_IMAGES,
} from "@/lib/client-image-ingest";
import {
  buildApiUrl,
  ingestCanonicalPayloadClient,
  ingestDeckClient,
  ingestDocumentFileClient,
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  ingestUnknownJsonClient,
  saveClientIngestWarning,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
  type ClientIngestResult,
} from "@/lib/client-ingest";
import { getActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  downloadGameDeckFile,
  isPortableGameDeckShape,
  parseImportedGameDeckJson,
} from "@/lib/deck-portability";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import {
  deleteTeacherDeck,
  listRecentTeacherDecks,
  saveTeacherDeck,
  saveTeacherSession,
  type SavedTeacherDeck,
} from "@/lib/teacher-firestore";

interface LauncherClientProps {
  simulatorEnabled: boolean;
}

interface SelectedSlideImage {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
}

const TARGET_COUNT_OPTIONS = [4, 6, 10] as const;
type TargetCountOption = (typeof TARGET_COUNT_OPTIONS)[number];

export function LauncherClient({ simulatorEnabled }: LauncherClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [recentDecks, setRecentDecks] = useState<SavedTeacherDeck[]>([]);
  const [loadingRecentDecks, setLoadingRecentDecks] = useState(false);

  const [textInput, setTextInput] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedImages, setSelectedImages] = useState<SelectedSlideImage[]>([]);
  const [targetCount, setTargetCount] = useState<TargetCountOption>(6);
  const [imageStatusAnnouncement, setImageStatusAnnouncement] = useState("");
  const [imageRejectionError, setImageRejectionError] = useState<string | null>(
    null,
  );
  const [isDraggingImages, setIsDraggingImages] = useState(false);

  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [copiedConsoleCode, setCopiedConsoleCode] = useState(false);
  const [bookmarkletHint, setBookmarkletHint] = useState(false);
  const [extensionDetailsOpen, setExtensionDetailsOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const bookmarkletLinkRef = useRef<HTMLAnchorElement>(null);
  const selectedImagesRef = useRef<SelectedSlideImage[]>([]);
  const [bookmarkletHref, setBookmarkletHref] = useState<string>("");
  const [consoleSnippet, setConsoleSnippet] = useState<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setExtensionDetailsOpen(window.matchMedia("(min-width: 1024px)").matches);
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
    const origin = window.location.origin;
    setBookmarkletHref(buildBookmarkletHref(origin));
    setConsoleSnippet(buildBookmarkletCode(origin));
  }, []);

  useEffect(() => {
    if (bookmarkletHref && bookmarkletLinkRef.current) {
      bookmarkletLinkRef.current.setAttribute("href", bookmarkletHref);
    }
  }, [bookmarkletHref]);

  useEffect(() => {
    if (!user?.uid) {
      setRecentDecks([]);
      return;
    }
    let cancelled = false;
    setLoadingRecentDecks(true);
    void listRecentTeacherDecks(user.uid, 10)
      .then((decks) => {
        if (!cancelled) {
          setRecentDecks(decks);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRecentDecks([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRecentDecks(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  function finishClientIngest(
    result: ClientIngestResult,
    source: "manual_import" | "vision_upload" | "demo",
  ) {
    if (result.aiWarning) {
      saveClientIngestWarning(result.sessionId, result.aiWarning);
    }
    if (user?.uid) {
      void saveTeacherDeck(user.uid, result.gameDeck, source).catch(() => {});
      void saveTeacherSession(user.uid, result.publicSession, {
        status: "lobby",
      }).catch(() => {});
    }
    router.push(`/lobby/${result.sessionId}`);
  }

  async function handleLaunchDemo(demo: DemoLessonEntry) {
    setIngestError(null);
    setImageRejectionError(null);
    setIsLoading(true);
    setLoadingMessage(`Carregando aula demo "${demo.title}"...`);
    try {
      if (shouldUseClientSideIngest()) {
        const result = await ingestCanonicalPayloadClient(demo.payload, {
          source: "demo",
        });
        finishClientIngest(result, "demo");
        return;
      }

      const response = await fetch(buildApiUrl("/api/ingest/payload"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demo.payload),
      });
      const data = (await response.json()) as {
        sessionId?: string;
        gameDeck?: GameDeck;
        message?: string;
      };
      if (!response.ok || !data.sessionId) {
        setIngestError(
          data.message ?? "Não foi possível carregar a aula demonstrativa.",
        );
        setIsLoading(false);
        return;
      }
      if (data.gameDeck) {
        hydrateMatchFromIngest({
          sessionId: data.sessionId,
          gameDeck: data.gameDeck,
          source: "demo",
        });
      }
      router.push(`/lobby/${data.sessionId}`);
    } catch {
      setIngestError("Erro de rede ao carregar a aula demonstrativa.");
      setIsLoading(false);
    }
  }

  async function handleReopenSavedDeck(saved: SavedTeacherDeck) {
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage(`Reabrindo "${saved.title}"...`);
    try {
      if (shouldUseClientSideIngest()) {
        const result = ingestDeckClient(saved.gameDeck, {
          source: "manual_import",
        });
        if (user?.uid) {
          void saveTeacherSession(user.uid, result.publicSession, {
            status: "lobby",
          }).catch(() => {});
        }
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
          data.message ?? "Não foi possível reabrir este baralho salvo.",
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
      router.push(`/lobby/${data.sessionId}`);
    } catch {
      setIngestError("Erro de rede ao reabrir o baralho salvo.");
      setIsLoading(false);
    }
  }

  async function handleDeleteSavedDeck(deckId: string) {
    if (!user?.uid) return;
    try {
      await deleteTeacherDeck(user.uid, deckId);
      setRecentDecks((prev) => prev.filter((item) => item.deckId !== deckId));
    } catch {
      setIngestError("Não foi possível excluir o baralho salvo.");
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
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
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

  function handleImageFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    appendSlideImages(files, "selecionada");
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
    appendSlideImages(files, "selecionada");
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
    setIsLoading(true);

    try {
      const runVisionWithFirestoreKey = async (aiKey: {
        apiKey: string;
        model: string;
      }) => {
        setLoadingMessage(
          `Comprimindo ${selectedImages.length} imagem(ns) de slides...`,
        );
        const compressedImages: Array<{ dataUrl: string }> = [];
        for (const item of selectedImages) {
          const dataUrl = await compressImageFileToJpegDataUrl(item.file);
          compressedImages.push({ dataUrl });
        }

        setLoadingMessage(
          `Lendo slides com IA (${aiKey.model}) e gerando ${targetCount} perguntas...`,
        );
        const visionResult = await ingestSlideImagesWithKeyClient(
          compressedImages,
          {
            apiKey: aiKey.apiKey,
            model: aiKey.model,
            targetCount,
            titleOverride: lessonTitle.trim() || undefined,
          },
        );
        finishClientIngest(visionResult, "vision_upload");
      };

      if (shouldUseClientSideIngest()) {
        const aiKey = user?.uid
          ? await getActiveAiKeyForTeacher(user.uid)
          : null;

        if (selectedImages.length > 0) {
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
          setLoadingMessage(
            aiKey
              ? `Extraindo perguntas com IA (${aiKey.model}) e montando o jogo...`
              : "Extraindo perguntas e montando o jogo no navegador...",
          );
          clientResult = await ingestDocumentFileClient(selectedFile, {
            targetCount,
            titleOverride: lessonTitle.trim() || undefined,
            aiKey,
          });
        } else {
          setLoadingMessage(
            aiKey
              ? `Extraindo perguntas com IA (${aiKey.model}) e montando o jogo...`
              : "Extraindo perguntas e montando o jogo no navegador...",
          );
          const trimmed = textInput.trim();
          if (!trimmed) {
            setIngestError(
              "Selecione um arquivo (.pptx, .pdf com texto, .txt, .json) ou cole o texto da aula.",
            );
            setIsLoading(false);
            return;
          }
          if (trimmed.startsWith("{")) {
            let parsedJson: unknown;
            try {
              parsedJson = JSON.parse(trimmed);
            } catch {
              setIngestError("O JSON colado está malformado.");
              setIsLoading(false);
              return;
            }
            clientResult = await ingestUnknownJsonClient(parsedJson, {
              targetCount,
              titleOverride: lessonTitle.trim() || undefined,
              source: "manual_import",
              aiKey,
            });
          } else {
            clientResult = await ingestPlainTextClient(trimmed, {
              targetCount,
              titleOverride: lessonTitle.trim() || undefined,
              aiKey,
            });
          }
        }

        finishClientIngest(clientResult, "manual_import");
        return;
      }

      let response: Response;

      if (selectedImages.length > 0) {
        const aiKey = user?.uid
          ? await getActiveAiKeyForTeacher(user.uid)
          : null;
        if (aiKey) {
          await runVisionWithFirestoreKey(aiKey);
          return;
        }

        setLoadingMessage(
          `Comprimindo ${selectedImages.length} imagem(ns) de slides...`,
        );
        const compressedImages: Array<{ dataUrl: string }> = [];
        for (const item of selectedImages) {
          const dataUrl = await compressImageFileToJpegDataUrl(item.file);
          compressedImages.push({ dataUrl });
        }

        setLoadingMessage(
          `Lendo slides e gerando ${targetCount} perguntas com IA...`,
        );
        response = await fetch(buildApiUrl("/api/ingest/vision"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(lessonTitle.trim() ? { title: lessonTitle.trim() } : {}),
            targetCount,
            images: compressedImages,
          }),
        });
      } else if (selectedFile) {
        setLoadingMessage("Extraindo perguntas e montando o jogo...");
        const formData = new FormData();
        formData.set("file", selectedFile);
        formData.set("targetCount", String(targetCount));
        if (lessonTitle.trim()) {
          formData.set("title", lessonTitle.trim());
        }
        response = await fetch(buildApiUrl("/api/ingest/document"), {
          method: "POST",
          body: formData,
        });
      } else {
        setLoadingMessage("Extraindo perguntas e montando o jogo...");
        const trimmed = textInput.trim();
        if (!trimmed) {
          setIngestError(
            "Envie/cole imagens de slides, selecione um arquivo (.pdf, .pptx, .txt, .json) ou cole o texto da aula.",
          );
          setIsLoading(false);
          return;
        }

        if (trimmed.startsWith("{")) {
          let parsedJson: unknown;
          try {
            parsedJson = JSON.parse(trimmed);
          } catch {
            setIngestError("O JSON colado está malformado.");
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
            response = await fetch(buildApiUrl("/api/sessions/from-deck"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ gameDeck: deckResult.gameDeck }),
            });
          } else {
            response = await fetch(
              buildApiUrl(`/api/ingest/payload?targetCount=${targetCount}`),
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
              ...(lessonTitle.trim() ? { title: lessonTitle.trim() } : {}),
            }),
          });
        }
      }

      const data = (await response.json()) as {
        sessionId?: string;
        gameDeck?: GameDeck;
        message?: string;
      };
      if (!response.ok || !data.sessionId) {
        setIngestError(
          data.message ?? "Não foi possível importar o material enviado.",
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
        if (user?.uid) {
          void saveTeacherDeck(
            user.uid,
            data.gameDeck,
            selectedImages.length > 0 ? "vision_upload" : "manual_import",
          ).catch(() => {});
        }
      }

      router.push(`/lobby/${data.sessionId}`);
    } catch (err) {
      setIngestError(
        err instanceof Error && shouldUseClientSideIngest()
          ? err.message
          : "Erro de rede ao importar a aula.",
      );
      setIsLoading(false);
    }
  }

  function handleBookmarkletDragStart(event: DragEvent<HTMLAnchorElement>) {
    if (!bookmarkletHref) return;
    event.dataTransfer.effectAllowed = "copyLink";
    event.dataTransfer.setData("text/uri-list", bookmarkletHref);
    event.dataTransfer.setData("text/plain", bookmarkletHref);
  }

  async function handleCopyBookmarklet() {
    if (!bookmarkletHref) return;
    try {
      await navigator.clipboard.writeText(bookmarkletHref);
      setCopiedBookmarklet(true);
      setTimeout(() => setCopiedBookmarklet(false), 2500);
    } catch {
      setCopiedBookmarklet(false);
    }
  }

  async function handleCopyConsoleSnippet() {
    if (!consoleSnippet) return;
    try {
      await navigator.clipboard.writeText(consoleSnippet);
      setCopiedConsoleCode(true);
      setTimeout(() => setCopiedConsoleCode(false), 2500);
    } catch {
      setCopiedConsoleCode(false);
    }
  }

  return (
    <div className="mobile-safe-shell mx-auto max-w-6xl lg:py-10">
      <header className="mb-6 sm:mb-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            AulaPlay
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
            Transforme sua aula em jogo em 1 clique
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Importe imagens/prints, PDF ou PowerPoint, ou conecte slides direto
            do navegador (Google Slides, Canva, PowerPoint Online, PDFs e web).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {simulatorEnabled && (
            <a
              href="/dev/stacy-simulator"
              className="touch-target inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Simulador de Integração (Dev)
            </a>
          )}
          <ThemeToggle />
          <UserMenu />
        </div>
      </header>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 flex items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-900 dark:bg-indigo-950/50"
        >
          <progress
            aria-label="Preparando jogo no AulaPlay"
            className="loading-spinner shrink-0"
          />
          <div className="flex-1">
            <p className="font-semibold text-indigo-950 dark:text-indigo-100">{loadingMessage}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div className="h-2.5 animate-pulse rounded bg-indigo-200 dark:bg-indigo-800" />
              <div className="h-2.5 animate-pulse rounded bg-indigo-200 dark:bg-indigo-800" />
              <div className="h-2.5 animate-pulse rounded bg-indigo-200 dark:bg-indigo-800" />
            </div>
          </div>
        </div>
      )}

      {ingestError && (
        <div
          role="alert"
          className="mb-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
        >
          <strong className="font-semibold">Não foi possível continuar: </strong>
          {ingestError}
        </div>
      )}

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-3 lg:items-start">
        <div className="space-y-6 sm:space-y-8 lg:col-span-2">
          {/* Bloco 1: Importar Aula */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 id="import-heading" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              1. Importar Aula (Imagens/Prints, PDF, PPTX, Texto ou JSON)
            </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Envie fotos/prints dos slides (até {MAX_LAUNCHER_IMAGES} imagens),
            suba um arquivo (<code>.pdf</code>, <code>.pptx</code>,{" "}
            <code>.txt</code>, <code>.aulaplay.json</code>) ou cole o texto
            abaixo.
          </p>

          <form
            onSubmit={handleImportSubmit}
            aria-labelledby="import-heading"
            className="mt-5 space-y-4"
          >
            {/* Upload e Colagem direta de Imagens de Slides (RF02 + RNF01 + RNF02) */}
            <div
              onPaste={handleImageDropZonePaste}
              onDragOver={handleImageDragOver}
              onDragLeave={handleImageDragLeave}
              onDrop={handleImageDrop}
              className={`rounded-xl border-2 border-dashed p-4 transition ${
                isDraggingImages
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
                  : "border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40"
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <label
                    htmlFor="lesson-images"
                    className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Imagens ou prints de slides (até {MAX_LAUNCHER_IMAGES})
                  </label>
                  <p
                    id="lesson-images-hint"
                    className="mt-0.5 text-xs text-slate-600 dark:text-slate-400"
                  >
                    Aceita <code>.png</code>, <code>.jpg</code> e{" "}
                    <code>.webp</code>. Escolha da galeria ou tire foto no
                    celular.
                    <span className="pointer-fine-only">
                      {" "}
                      No computador, arraste aqui ou aperte{" "}
                      <kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        Ctrl+V
                      </kbd>{" "}
                      /{" "}
                      <kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        Cmd+V
                      </kbd>{" "}
                      para colar prints do Canva ou PowerPoint.
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap shrink-0 items-center gap-2">
                  <input
                    ref={imageInputRef}
                    id="lesson-images"
                    name="images"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    aria-describedby="lesson-images-hint"
                    onChange={handleImageFileChange}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={
                      isLoading || selectedImages.length >= MAX_LAUNCHER_IMAGES
                    }
                    onClick={() => imageInputRef.current?.click()}
                    className="rounded-lg border border-indigo-300 bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                  >
                    Selecionar ou tirar foto ({selectedImages.length}/
                    {MAX_LAUNCHER_IMAGES})
                  </button>
                  {selectedImages.length > 0 && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={handleClearAllImages}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      Limpar
                    </button>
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
                        <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Slide {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(img.id)}
                          aria-label={`Remover slide ${idx + 1} (${img.name})`}
                          className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          Remover
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="lesson-title"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Título da aula (opcional)
                </label>
                <input
                  id="lesson-title"
                  name="title"
                  type="text"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="Ex.: Fotossíntese — 7º Ano"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="lesson-file"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Ou arquivo da aula (.pdf, .pptx, .txt, .aulaplay.json)
                </label>
                <input
                  ref={fileInputRef}
                  id="lesson-file"
                  name="file"
                  type="file"
                  accept=".pdf,.pptx,.txt,.json,.aulaplay.json"
                  onChange={(e) => {
                    const nextFile = e.target.files?.[0] ?? null;
                    setSelectedFile(nextFile);
                    if (nextFile && selectedImages.length > 0) {
                      handleClearAllImages();
                    }
                  }}
                  className="mt-1 block w-full text-base sm:text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100 dark:text-slate-300 dark:file:bg-indigo-950 dark:file:text-indigo-200 dark:hover:file:bg-indigo-900"
                />
              </div>
            </div>

            {/* Seletor de quantidade de questões (IA) — radio buttons acessíveis (RF04 + RNF01) */}
            <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Quantidade de questões (geração com IA)
              </legend>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {TARGET_COUNT_OPTIONS.map((qty) => {
                  const radioId = `target-count-${qty}`;
                  const isSelected = targetCount === qty;
                  return (
                    <label
                      key={qty}
                      htmlFor={radioId}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                        isSelected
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
                        onChange={() => setTargetCount(qty)}
                        className="accent-indigo-600"
                      />
                      <span>
                        {qty} questões{qty === 6 ? " (padrão)" : ""}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="lesson-text"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Ou cole o texto dos slides / JSON canônico
              </label>
              <textarea
                id="lesson-text"
                name="text"
                rows={4}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Cole aqui o texto dos slides (separados por --- ou Slide N) ou um JSON CanonicalLessonPayload v1.0..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-base sm:text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {selectedImages.length > 0 ? (
                <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {selectedImages.length} imagem(ns) pronta(s) para leitura
                  visual ({targetCount} questões).
                </span>
              ) : selectedFile ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-xs font-medium text-slate-600 underline dark:text-slate-400"
                >
                  Remover arquivo ({selectedFile.name})
                </button>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Até 15 imagens comprimidas automaticamente, 15 MB para
                  documentos ou 512 KB para JSON.
                </span>
              )}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full sm:w-auto rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
              >
                Importar e Gerar Jogo
              </button>
            </div>
          </form>
        </section>

          <section
            aria-labelledby="demo-lessons-heading"
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="demo-lessons-heading"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100"
                >
                  Aulas Demo (1 clique)
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Experimente imediatamente uma aula pronta no modo Equipes ou
                  Turma na Lousa (Zero-Celular).
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                Prontas para projetar
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {DEMO_LESSONS.map((demo) => (
                <article
                  key={demo.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div>
                    <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                      {demo.badge}
                    </span>
                    <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                      {demo.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                      {demo.subject} · {demo.grade} · {demo.questionCount} questões
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {demo.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleLaunchDemo(demo)}
                    className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    Abrir Aula Demo →
                  </button>
                </article>
              ))}
            </div>
          </section>

          {user && (loadingRecentDecks || recentDecks.length > 0) && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Meus baralhos recentes
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    Salvos na sua conta para reabrir no Lobby sem reprocessar com IA.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {recentDecks.length} salvo(s)
                </span>
              </div>

              {loadingRecentDecks ? (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  Carregando seus baralhos...
                </p>
              ) : (
                <ul role="list" className="mt-4 space-y-2.5">
                  {recentDecks.map((saved) => (
                    <li
                      key={saved.deckId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                          {saved.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {saved.questionCount} questões
                          {saved.subject ? ` · ${saved.subject}` : ""}
                          {saved.grade ? ` · ${saved.grade}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void handleReopenSavedDeck(saved)}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60"
                        >
                          Abrir no Lobby
                        </button>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => downloadGameDeckFile(saved.gameDeck)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Exportar .aulaplay.json
                        </button>
                        <button
                          type="button"
                          disabled={isLoading}
                          aria-label={`Excluir baralho ${saved.title}`}
                          onClick={() => void handleDeleteSavedDeck(saved.deckId)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-red-900 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/50"
                        >
                          Excluir
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Coluna lateral: Conectar Slides */}
        <div className="space-y-6 sm:space-y-8">
          {/* Bloco 2: Conectar Slides do Navegador (Extensão MV3 + Favorito/Console) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              2. Conectar Slides do Navegador
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              No computador, capture direto do <strong>Google Slides</strong>,{" "}
              <strong>Canva</strong>, <strong>PowerPoint Online</strong>,{" "}
              <strong>PDF aberto no Chrome</strong> ou qualquer página de aula.
            </p>

            <details
              open={extensionDetailsOpen}
              onToggle={(e) => setExtensionDetailsOpen(e.currentTarget.open)}
              className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/40"
            >
              <summary className="cursor-pointer text-xs font-bold text-indigo-950 dark:text-indigo-200">
                Usar Extensão no Computador (Chrome Desktop)
              </summary>

              <p className="mt-2 text-xs text-slate-700 lg:hidden dark:text-slate-300">
                Disponível para Google Chrome em computadores (Windows, Mac ou
                Chromebook). No celular, use fotos/arquivos acima.
              </p>

              <div className="mt-3">
                <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                  Extensão Chrome · AulaPlay
                </span>
                <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs text-slate-700 dark:text-slate-300">
                  <li>
                    Abra <code>chrome://extensions</code> e ative o{" "}
                    <strong>Modo do desenvolvedor</strong>.
                  </li>
                  <li>
                    Clique em <strong>Carregar sem compactação</strong> e
                    selecione <code>packages/stacy-extension/dist</code> (ou
                    extraia o <code>.zip</code> abaixo).
                  </li>
                  <li>
                    Abra seus slides no{" "}
                    <strong>Google Slides, PDF, Canva, PowerPoint ou Web</strong>{" "}
                    e clique no ícone do <strong>AulaPlay</strong> na barra do
                    Chrome.
                  </li>
                </ol>
                <a
                  href="/downloads/stacy-lousa-extension.zip"
                  download="aulaplay-extension.zip"
                  className="touch-target mt-3 inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  Baixar Extensão AulaPlay (.zip)
                </a>
              </div>

              <details className="mt-4 rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-slate-700 dark:bg-slate-900/80">
                <summary className="cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Alternativas sem extensão (Console F12 ou Favorito)
                </summary>

                <div className="mt-3 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyConsoleSnippet()}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedConsoleCode
                      ? "Script copiado! Na página dos slides aperte F12 → Console → Cole e Enter."
                      : "Copiar script rápido para Console (F12)"}
                  </button>

                  <a
                    ref={(node) => {
                      bookmarkletLinkRef.current = node;
                      if (node && bookmarkletHref) {
                        node.setAttribute("href", bookmarkletHref);
                      }
                    }}
                    draggable
                    onDragStart={handleBookmarkletDragStart}
                    onClick={(event) => {
                      event.preventDefault();
                      setBookmarkletHint(true);
                    }}
                    className="pointer-fine-only inline-flex cursor-grab items-center justify-center rounded-lg border-2 border-dashed border-indigo-400 bg-indigo-50 px-4 py-2 text-center text-xs font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                  >
                    Abrir no AulaPlay
                  </a>

                  {bookmarkletHint && (
                    <p
                      role="status"
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                    >
                      Nota: se o Chrome ou a política de segurança da página
                      bloquear o favorito <code>javascript:</code>, use a{" "}
                      <strong>Extensão Chrome</strong> acima ou o{" "}
                      <strong>script de Console (F12)</strong>.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyBookmarklet()}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedBookmarklet
                      ? "URL copiada! Clique com botão direito na Barra de Favoritos → Adicionar página."
                      : "Copiar URL do Favorito (Bookmarklet)"}
                  </button>
                </div>
              </details>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}

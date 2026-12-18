"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CanonicalLessonSource, GameDeck } from "@lousa-viva/contracts";
import { useAuth } from "@/components/AuthProvider";
import { getActiveAiKeyForTeacher } from "@/lib/admin-firestore";
import {
  buildApiUrl,
  ingestCanonicalPayloadClient,
  ingestDocumentFileClient,
  ingestSlideImagesWithKeyClient,
  saveClientIngestWarning,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
  type ClientIngestResult,
} from "@/lib/client-ingest";
import {
  extractFragmentPayloadFromHash,
  extractTokenFromLocation,
  isOriginAllowed,
  isValidPostMessagePayloadEvent,
  stripSensitiveParamsFromUrl,
  validateReturnUrl,
} from "@/lib/launch-protocol";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import {
  saveTeacherDeck,
  saveTeacherSession,
} from "@/lib/teacher-firestore";

type LaunchMode = "fragment" | "postmessage" | "deeplink" | "extension" | "invalid";

type ExtensionHandoffPayload =
  | {
      kind: "payload";
      payload: unknown;
      title?: string;
      targetCount?: number;
      returnUrl?: string;
    }
  | {
      kind: "document";
      fileBase64: string;
      filename: string;
      mimeType: string;
      title?: string;
      targetCount?: number;
      returnUrl?: string;
    }
  | {
      kind: "vision";
      images: Array<{ dataUrl: string }>;
      title?: string;
      targetCount?: number;
      returnUrl?: string;
    };

const MAX_EXTENSION_CHUNKS = 512;

function sanitizeExtensionReturnUrl(
  rawUrl: string | undefined,
  allowedStacyOrigins: string[],
): string | undefined {
  const allowed = validateReturnUrl(rawUrl, allowedStacyOrigins);
  if (allowed) return allowed;
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.username || parsed.password) return undefined;
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    if (parsed.protocol === "https:" || isLocalHttp) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function base64ToFile(base64: string, filename: string, mimeType: string): File {
  const clean = base64.replace(/^data:[^;]+;base64,/, "").trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename || "aula.pptx", {
    type: mimeType || "application/octet-stream",
  });
}

interface LaunchClientProps {
  mode?: LaunchMode;
  nonce?: string;
  lessonId?: string;
  openerOriginParam?: string;
  safeReturnUrl?: string;
  allowedStacyOrigins: string[];
}

function cleanCurrentLocationUrl(): void {
  const cleanedPath = stripSensitiveParamsFromUrl(window.location.href);
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (cleanedPath !== currentPath) {
    window.history.replaceState(null, "", cleanedPath);
  }
}

export function LaunchClient({
  mode: propMode,
  nonce: propNonce,
  lessonId: propLessonId,
  openerOriginParam: propOpenerOriginParam,
  safeReturnUrl: propSafeReturnUrl,
  allowedStacyOrigins,
}: LaunchClientProps) {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useAuth();
  const [statusMessage, setStatusMessage] = useState(
    "Conectando com os slides da aula...",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [extensionHandoff, setExtensionHandoff] =
    useState<ExtensionHandoffPayload | null>(null);
  const extensionProcessedRef = useRef(false);

  const [queryResolved, setQueryResolved] = useState<{
    ready: boolean;
    mode: LaunchMode;
    nonce?: string;
    lessonId?: string;
    openerOriginParam?: string;
    safeReturnUrl?: string;
    targetCount?: number;
  }>(() =>
    propMode
      ? {
          ready: true,
          mode: propMode,
          nonce: propNonce,
          lessonId: propLessonId,
          openerOriginParam: propOpenerOriginParam,
          safeReturnUrl: propSafeReturnUrl,
        }
      : {
          ready: false,
          mode: "invalid",
        },
  );

  const persistAndRedirectClient = useCallback(
    (result: ClientIngestResult, deckSource: string) => {
      if (result.aiWarning) {
        saveClientIngestWarning(result.sessionId, result.aiWarning);
      }
      if (user?.uid) {
        void saveTeacherDeck(user.uid, result.gameDeck, deckSource).catch(
          () => {},
        );
        void saveTeacherSession(user.uid, result.publicSession, {
          status: "lobby",
        }).catch(() => {});
      }
      router.replace(`/lobby/${result.sessionId}`);
    },
    [router, user?.uid],
  );

  useEffect(() => {
    if (propMode) return;
    const sp = new URLSearchParams(window.location.search);
    const rawMode = sp.get("mode") ?? undefined;
    const qNonce = sp.get("nonce") ?? undefined;
    const qLessonId = sp.get("lessonId") ?? undefined;
    const qOpenerOrigin = sp.get("openerOrigin") ?? undefined;
    const rawTarget = sp.get("targetCount");
    const parsedTarget = rawTarget ? Number(rawTarget) : undefined;
    const qReturnUrl = validateReturnUrl(
      sp.get("returnUrl") ?? undefined,
      allowedStacyOrigins,
    );
    const derivedMode: LaunchMode =
      rawMode === "fragment"
        ? "fragment"
        : rawMode === "extension" && Boolean(qNonce)
          ? "extension"
          : rawMode === "postmessage" && Boolean(qNonce)
            ? "postmessage"
            : Boolean(qLessonId)
              ? "deeplink"
              : "invalid";

    setQueryResolved({
      ready: true,
      mode: derivedMode,
      nonce: qNonce,
      lessonId: qLessonId,
      openerOriginParam: qOpenerOrigin,
      safeReturnUrl: qReturnUrl,
      targetCount:
        parsedTarget !== undefined && Number.isFinite(parsedTarget)
          ? parsedTarget
          : undefined,
    });
  }, [allowedStacyOrigins, propMode]);

  const {
    mode,
    nonce,
    lessonId,
    openerOriginParam,
    safeReturnUrl,
    targetCount: queryTargetCount,
  } = queryResolved;

  useEffect(() => {
    if (!queryResolved.ready) return;
    const fragmentResult = extractFragmentPayloadFromHash(window.location.hash);
    const targetCountParam = new URLSearchParams(window.location.search).get(
      "targetCount",
    );

    if (mode === "fragment" || fragmentResult.present) {
      cleanCurrentLocationUrl();

      if (!fragmentResult.present || !fragmentResult.ok) {
        setErrorMessage(
          fragmentResult.present
            ? fragmentResult.error
            : "Nenhum conteúdo de slide foi encontrado no link de abertura. Tente novamente pela extensão/favorito ou importe manualmente.",
        );
        return;
      }

      if (nonce && window.opener && openerOriginParam) {
        const normalizedOpener = openerOriginParam
          .trim()
          .toLowerCase()
          .replace(/\/+$/, "");
        if (isOriginAllowed(normalizedOpener, allowedStacyOrigins)) {
          try {
            window.opener.postMessage({ type: "LOUSA_ACK", nonce }, normalizedOpener);
          } catch {
            // Opener may be isolated by COOP; safe to ignore
          }
        }
      }

      if (shouldUseClientSideIngest() && isConfigured && authLoading) {
        setStatusMessage("Validando sua sessão de professor...");
        return;
      }

      let cancelled = false;
      setStatusMessage("Slides recebidos! Extraindo perguntas e abrindo o Lobby...");

      void (async () => {
        try {
          const rawSource = (fragmentResult.payload as { source?: CanonicalLessonSource } | null)?.source;

          if (shouldUseClientSideIngest()) {
            const targetNum = targetCountParam ? Number(targetCountParam) : undefined;
            const aiKey = user?.uid
              ? await getActiveAiKeyForTeacher(user.uid)
              : null;
            if (cancelled) return;
            const result = await ingestCanonicalPayloadClient(fragmentResult.payload, {
              ...(Number.isFinite(targetNum) ? { targetCount: targetNum } : {}),
              source: rawSource ?? "bookmarklet",
              ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
              aiKey,
              onProgress: setStatusMessage,
            });
            if (cancelled) return;
            persistAndRedirectClient(result, rawSource ?? "bookmarklet");
            return;
          }

          const ingestUrl = buildApiUrl(
            targetCountParam
              ? `/api/ingest/payload?targetCount=${encodeURIComponent(targetCountParam)}`
              : "/api/ingest/payload",
          );
          const response = await fetch(ingestUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fragmentResult.payload),
          });
          const data = (await response.json()) as {
            sessionId?: string;
            gameDeck?: GameDeck;
            message?: string;
          };
          if (cancelled) return;

          if (!response.ok || !data.sessionId) {
            setErrorMessage(
              data.message ?? "Não foi possível processar os slides recebidos.",
            );
            return;
          }

          if (data.gameDeck) {
            hydrateMatchFromIngest({
              sessionId: data.sessionId,
              gameDeck: data.gameDeck,
              source: rawSource ?? "bookmarklet",
              ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
            });
          }

          router.replace(`/lobby/${data.sessionId}`);
        } catch (err) {
          if (!cancelled) {
            setErrorMessage(
              err instanceof Error && shouldUseClientSideIngest()
                ? err.message
                : "Erro ao enviar os slides recebidos para o servidor.",
            );
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }

    if (mode === "invalid") {
      cleanCurrentLocationUrl();
      setErrorMessage(
        "Parâmetros de abertura inválidos ou ausentes. Importe a aula manualmente pela página inicial.",
      );
    }
    return undefined;
  }, [allowedStacyOrigins, authLoading, isConfigured, mode, nonce, openerOriginParam, persistAndRedirectClient, queryResolved.ready, router, safeReturnUrl, user?.uid]);

  useEffect(() => {
    if (mode !== "deeplink" || !lessonId) {
      return;
    }

    const token = extractTokenFromLocation(
      window.location.search,
      window.location.hash,
    );
    cleanCurrentLocationUrl();

    if (!token) {
      setErrorMessage(
        "Token de acesso da E-Stacy ausente ou expirado. Volte para a aula ou importe manualmente.",
      );
      return;
    }

    let cancelled = false;
    setStatusMessage("Carregando slides da aula e gerando perguntas...");

    void (async () => {
      try {
        const response = await fetch("/api/ingest/stacy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessonId,
            token,
            ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
          }),
        });
        const data = (await response.json()) as {
          sessionId?: string;
          gameDeck?: GameDeck;
          message?: string;
        };
        if (cancelled) return;

        if (!response.ok || !data.sessionId) {
          setErrorMessage(
            data.message ?? "Não foi possível carregar a aula da E-Stacy.",
          );
          return;
        }

        if (data.gameDeck) {
          hydrateMatchFromIngest({
            sessionId: data.sessionId,
            gameDeck: data.gameDeck,
            source: "stacy_api",
            ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
          });
        }

        router.replace(`/lobby/${data.sessionId}`);
      } catch {
        if (!cancelled) {
          setErrorMessage(
            "Falha de comunicação ao consultar a aula na E-Stacy.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [lessonId, mode, router, safeReturnUrl]);

  useEffect(() => {
    if (mode !== "postmessage" || !nonce) {
      return;
    }
    // Skip postMessage polling if fragment payload was already handled
    if (extractFragmentPayloadFromHash(window.location.hash).present) {
      return;
    }

    const normalizedAllowed = allowedStacyOrigins.map((origin) =>
      origin.trim().toLowerCase().replace(/\/+$/, ""),
    );

    const candidateOrigins = (() => {
      if (openerOriginParam) {
        const normalizedParam = openerOriginParam
          .trim()
          .toLowerCase()
          .replace(/\/+$/, "");
        if (isOriginAllowed(normalizedParam, allowedStacyOrigins)) {
          return [normalizedParam];
        }
        return [];
      }
      return normalizedAllowed.filter((origin) => !origin.includes("*"));
    })();

    if (candidateOrigins.length === 0) {
      setErrorMessage(
        `Origem não autorizada para integração (${openerOriginParam ?? "desconhecida"}).`,
      );
      return;
    }

    if (!window.opener) {
      setErrorMessage(
        "Não foi possível comunicar com a aba de origem (window.opener bloqueado por política COOP do navegador). Use a Extensão Chrome de Piloto na página inicial ou importe o arquivo manualmente.",
      );
      return;
    }

    let finished = false;

    const sendReady = () => {
      if (!window.opener || candidateOrigins.length === 0) {
        return;
      }
      for (const targetOrigin of candidateOrigins) {
        try {
          window.opener.postMessage(
            { type: "LOUSA_READY", nonce },
            targetOrigin,
          );
        } catch {
          // Ignore origin mismatch errors when probing authorized origins
        }
      }
    };

    const onMessage = async (event: MessageEvent<unknown>) => {
      if (finished) return;
      const check = isValidPostMessagePayloadEvent(
        { origin: event.origin, data: event.data },
        nonce,
        allowedStacyOrigins,
      );
      if (!check.ok) {
        return;
      }

      finished = true;
      clearInterval(readyInterval);
      clearTimeout(timeoutTimer);

      try {
        window.opener?.postMessage(
          { type: "LOUSA_ACK", nonce },
          event.origin,
        );
      } catch {
        // Ignore if opener was closed
      }

      setStatusMessage("Slides recebidos! Extraindo perguntas...");

      try {
        const rawSource = (check.payload as { source?: CanonicalLessonSource } | null)?.source;

        if (shouldUseClientSideIngest()) {
          const aiKey = user?.uid
            ? await getActiveAiKeyForTeacher(user.uid)
            : null;
          const result = await ingestCanonicalPayloadClient(check.payload, {
            source: rawSource ?? "stacy_postmessage",
            ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
            aiKey,
            onProgress: setStatusMessage,
          });
          persistAndRedirectClient(result, rawSource ?? "stacy_postmessage");
          return;
        }

        const response = await fetch(buildApiUrl("/api/ingest/payload"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(check.payload),
        });
        const data = (await response.json()) as {
          sessionId?: string;
          gameDeck?: GameDeck;
          message?: string;
        };
        if (!response.ok || !data.sessionId) {
          setErrorMessage(
            data.message ?? "Não foi possível processar os slides recebidos.",
          );
          return;
        }

        if (data.gameDeck) {
          hydrateMatchFromIngest({
            sessionId: data.sessionId,
            gameDeck: data.gameDeck,
            source: rawSource ?? "stacy_postmessage",
            ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
          });
        }

        router.replace(`/lobby/${data.sessionId}`);
      } catch {
        setErrorMessage("Erro ao enviar os slides recebidos para o servidor.");
      }
    };

    window.addEventListener("message", onMessage);
    sendReady();
    const readyInterval = setInterval(sendReady, 500);
    const timeoutTimer = setTimeout(() => {
      if (finished) return;
      finished = true;
      clearInterval(readyInterval);
      setErrorMessage(
        "Tempo esgotado aguardando os slides da aba de origem (10s). Você pode voltar ou importar manualmente.",
      );
    }, 10_000);

    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(readyInterval);
      clearTimeout(timeoutTimer);
    };
  }, [allowedStacyOrigins, mode, nonce, openerOriginParam, persistAndRedirectClient, router, safeReturnUrl, user?.uid]);

  useEffect(() => {
    if (!queryResolved.ready || mode !== "extension" || !nonce) {
      return;
    }

    let settled = false;
    const chunksByIndex = new Map<number, string>();
    let expectedTotalChunks: number | null = null;

    setStatusMessage("Recebendo captura da Extensão Chrome...");

    const acceptHandoff = (rawHandoff: unknown) => {
      if (settled || !rawHandoff || typeof rawHandoff !== "object") return;
      const candidate = rawHandoff as { kind?: unknown };
      if (
        candidate.kind !== "payload" &&
        candidate.kind !== "document" &&
        candidate.kind !== "vision"
      ) {
        return;
      }
      settled = true;
      clearTimeout(timeoutTimer);
      try {
        window.postMessage(
          { type: "LOUSA_EXTENSION_RECEIVED", nonce },
          window.location.origin,
        );
      } catch {
        // Ignore postMessage failures
      }
      setExtensionHandoff(candidate as ExtensionHandoffPayload);
    };

    const onExtensionMessage = (event: MessageEvent<unknown>) => {
      if (settled || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data as
        | {
            type?: unknown;
            nonce?: unknown;
            handoff?: unknown;
            chunkIndex?: unknown;
            totalChunks?: unknown;
            data?: unknown;
          }
        | null
        | undefined;
      if (!data || data.nonce !== nonce) {
        return;
      }

      if (data.type === "LOUSA_EXTENSION_HANDOFF") {
        acceptHandoff(data.handoff);
        return;
      }

      if (
        data.type === "LOUSA_EXTENSION_CHUNK" &&
        typeof data.chunkIndex === "number" &&
        typeof data.totalChunks === "number" &&
        typeof data.data === "string" &&
        Number.isInteger(data.chunkIndex) &&
        Number.isInteger(data.totalChunks) &&
        data.totalChunks >= 1 &&
        data.totalChunks <= MAX_EXTENSION_CHUNKS &&
        data.chunkIndex >= 0 &&
        data.chunkIndex < data.totalChunks
      ) {
        expectedTotalChunks = data.totalChunks;
        chunksByIndex.set(data.chunkIndex, data.data);
        if (chunksByIndex.size === expectedTotalChunks) {
          let assembled = "";
          for (let i = 0; i < expectedTotalChunks; i += 1) {
            const part = chunksByIndex.get(i);
            if (part === undefined) return;
            assembled += part;
          }
          try {
            const parsed = JSON.parse(assembled) as unknown;
            acceptHandoff(parsed);
          } catch {
            settled = true;
            clearTimeout(timeoutTimer);
            setErrorMessage(
              "Não foi possível decodificar os dados enviados pela extensão Chrome.",
            );
          }
        }
      }
    };

    window.addEventListener("message", onExtensionMessage);
    try {
      window.postMessage(
        { type: "LOUSA_EXTENSION_LISTENING", nonce },
        window.location.origin,
      );
    } catch {
      // Ignore postMessage failures
    }

    const timeoutTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setErrorMessage(
        "Tempo esgotado aguardando a captura da Extensão Chrome. Tente clicar na extensão novamente ou importe o arquivo manualmente.",
      );
    }, 15_000);

    return () => {
      window.removeEventListener("message", onExtensionMessage);
      clearTimeout(timeoutTimer);
    };
  }, [mode, nonce, queryResolved.ready]);

  useEffect(() => {
    if (!extensionHandoff || extensionProcessedRef.current) {
      return;
    }
    if (shouldUseClientSideIngest() && isConfigured && authLoading) {
      setStatusMessage("Validando sua sessão de professor...");
      return;
    }

    extensionProcessedRef.current = true;
    let cancelled = false;
    const effectiveTargetCount =
      extensionHandoff.targetCount ?? queryTargetCount ?? 6;
    const resolvedReturnUrl = sanitizeExtensionReturnUrl(
      extensionHandoff.returnUrl,
      allowedStacyOrigins,
    );

    setStatusMessage("Processando slides da extensão e montando o Lobby...");

    void (async () => {
      try {
        if (shouldUseClientSideIngest()) {
          const aiKey = user?.uid
            ? await getActiveAiKeyForTeacher(user.uid)
            : null;
          if (cancelled) return;

          if (extensionHandoff.kind === "vision") {
            if (!aiKey) {
              setErrorMessage(STATIC_VISION_GUIDANCE_MESSAGE);
              return;
            }
            setStatusMessage("Analisando slides e montando o Lobby...");
            const result = await ingestSlideImagesWithKeyClient(
              extensionHandoff.images,
              {
                apiKey: aiKey.apiKey,
                model: aiKey.model,
                provider: aiKey.provider,
                targetCount: effectiveTargetCount,
                titleOverride: extensionHandoff.title,
                source: "manual_import",
                returnUrl: resolvedReturnUrl,
              },
            );
            if (cancelled) return;
            persistAndRedirectClient(result, "chrome_extension_vision");
            return;
          }

          if (extensionHandoff.kind === "document") {
            const docFile = base64ToFile(
              extensionHandoff.fileBase64,
              extensionHandoff.filename,
              extensionHandoff.mimeType,
            );
            const result = await ingestDocumentFileClient(docFile, {
              targetCount: effectiveTargetCount,
              titleOverride: extensionHandoff.title,
              source: "manual_import",
              returnUrl: resolvedReturnUrl,
              aiKey,
              onProgress: setStatusMessage,
            });
            if (cancelled) return;
            persistAndRedirectClient(result, "chrome_extension");
            return;
          }

          const rawSource = (
            extensionHandoff.payload as { source?: CanonicalLessonSource } | null
          )?.source;
          const result = await ingestCanonicalPayloadClient(
            extensionHandoff.payload,
            {
              targetCount: effectiveTargetCount,
              titleOverride: extensionHandoff.title,
              source: rawSource ?? "stacy_postmessage",
              returnUrl: resolvedReturnUrl,
              aiKey,
              onProgress: setStatusMessage,
            },
          );
          if (cancelled) return;
          persistAndRedirectClient(result, "chrome_extension");
          return;
        }

        let response: Response;
        let deckSource = "chrome_extension";

        if (extensionHandoff.kind === "vision") {
          deckSource = "chrome_extension_vision";
          response = await fetch(buildApiUrl("/api/ingest/vision"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              images: extensionHandoff.images,
              title: extensionHandoff.title,
              targetCount: effectiveTargetCount,
              ...(resolvedReturnUrl ? { returnUrl: resolvedReturnUrl } : {}),
            }),
          });
        } else if (extensionHandoff.kind === "document") {
          const docFile = base64ToFile(
            extensionHandoff.fileBase64,
            extensionHandoff.filename,
            extensionHandoff.mimeType,
          );
          const form = new FormData();
          form.append("file", docFile, extensionHandoff.filename);
          form.append("targetCount", String(effectiveTargetCount));
          if (extensionHandoff.title) {
            form.append("title", extensionHandoff.title);
          }
          response = await fetch(buildApiUrl("/api/ingest/document"), {
            method: "POST",
            body: form,
          });
        } else {
          response = await fetch(
            buildApiUrl(
              `/api/ingest/payload?targetCount=${encodeURIComponent(String(effectiveTargetCount))}`,
            ),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(extensionHandoff.payload),
            },
          );
        }

        const data = (await response.json()) as {
          sessionId?: string;
          gameDeck?: GameDeck;
          message?: string;
        };
        if (cancelled) return;
        if (!response.ok || !data.sessionId) {
          setErrorMessage(
            data.message ??
              "Não foi possível processar os slides enviados pela extensão.",
          );
          return;
        }
        if (data.gameDeck) {
          hydrateMatchFromIngest({
            sessionId: data.sessionId,
            gameDeck: data.gameDeck,
            source: "manual_import",
            ...(resolvedReturnUrl ? { returnUrl: resolvedReturnUrl } : {}),
          });
          if (user?.uid) {
            void saveTeacherDeck(user.uid, data.gameDeck, deckSource).catch(
              () => {},
            );
          }
        }
        router.replace(`/lobby/${data.sessionId}`);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Falha ao processar a captura recebida pela extensão Chrome.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    allowedStacyOrigins,
    authLoading,
    extensionHandoff,
    isConfigured,
    persistAndRedirectClient,
    queryTargetCount,
    router,
    user?.uid,
  ]);

  const effectiveSafeReturnUrl =
    safeReturnUrl ??
    sanitizeExtensionReturnUrl(extensionHandoff?.returnUrl, allowedStacyOrigins);

  return (
    <main className="mobile-safe-shell mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center text-center">
      {!errorMessage ? (
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <progress
            aria-label="Conectando aula com AulaPlay"
            className="loading-spinner mx-auto"
          />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
            Abrindo AulaPlay
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{statusMessage}</p>
        </div>
      ) : (
        <div
          role="alert"
          className="w-full rounded-2xl border border-red-200 bg-white p-6 sm:p-8 shadow-sm dark:border-red-900 dark:bg-slate-900"
        >
          <h1 className="text-xl font-bold text-red-800 dark:text-red-300">
            Não foi possível abrir a aula
          </h1>
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{errorMessage}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {effectiveSafeReturnUrl && (
              <a
                href={effectiveSafeReturnUrl}
                className="touch-target justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Voltar para a Aula
              </a>
            )}
            <Link
              href="/"
              className="touch-target justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Importar manualmente
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

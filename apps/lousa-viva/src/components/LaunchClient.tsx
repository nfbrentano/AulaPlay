"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CanonicalLessonSource, GameDeck } from "@lousa-viva/contracts";
import { useAuth } from "@/components/AuthProvider";
import {
  buildApiUrl,
  ingestCanonicalPayloadClient,
  shouldUseClientSideIngest,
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

interface LaunchClientProps {
  mode?: "fragment" | "postmessage" | "deeplink" | "invalid";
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
  const { user } = useAuth();
  const [statusMessage, setStatusMessage] = useState(
    "Conectando com os slides da aula...",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [queryResolved, setQueryResolved] = useState<{
    ready: boolean;
    mode: "fragment" | "postmessage" | "deeplink" | "invalid";
    nonce?: string;
    lessonId?: string;
    openerOriginParam?: string;
    safeReturnUrl?: string;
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

  useEffect(() => {
    if (propMode) return;
    const sp = new URLSearchParams(window.location.search);
    const rawMode = sp.get("mode") ?? undefined;
    const qNonce = sp.get("nonce") ?? undefined;
    const qLessonId = sp.get("lessonId") ?? undefined;
    const qOpenerOrigin = sp.get("openerOrigin") ?? undefined;
    const qReturnUrl = validateReturnUrl(
      sp.get("returnUrl") ?? undefined,
      allowedStacyOrigins,
    );
    const derivedMode =
      rawMode === "fragment"
        ? "fragment"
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
    });
  }, [allowedStacyOrigins, propMode]);

  const { mode, nonce, lessonId, openerOriginParam, safeReturnUrl } =
    queryResolved;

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

      let cancelled = false;
      setStatusMessage("Slides recebidos! Extraindo perguntas e abrindo o Lobby...");

      void (async () => {
        try {
          const rawSource = (fragmentResult.payload as { source?: CanonicalLessonSource } | null)?.source;

          if (shouldUseClientSideIngest()) {
            const targetNum = targetCountParam ? Number(targetCountParam) : undefined;
            const result = await ingestCanonicalPayloadClient(fragmentResult.payload, {
              ...(Number.isFinite(targetNum) ? { targetCount: targetNum } : {}),
              source: rawSource ?? "bookmarklet",
              ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
            });
            if (cancelled) return;
            if (user?.uid) {
              void saveTeacherDeck(user.uid, result.gameDeck, rawSource ?? "bookmarklet").catch(() => {});
              void saveTeacherSession(user.uid, result.publicSession, { status: "lobby" }).catch(() => {});
            }
            router.replace(`/lobby/${result.sessionId}`);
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
  }, [allowedStacyOrigins, mode, nonce, openerOriginParam, queryResolved.ready, router, safeReturnUrl, user?.uid]);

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
          const result = await ingestCanonicalPayloadClient(check.payload, {
            source: rawSource ?? "stacy_postmessage",
            ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
          });
          if (user?.uid) {
            void saveTeacherDeck(user.uid, result.gameDeck, rawSource ?? "stacy_postmessage").catch(() => {});
            void saveTeacherSession(user.uid, result.publicSession, { status: "lobby" }).catch(() => {});
          }
          router.replace(`/lobby/${result.sessionId}`);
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
  }, [allowedStacyOrigins, mode, nonce, openerOriginParam, router, safeReturnUrl]);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      {!errorMessage ? (
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <progress
            aria-label="Conectando aula com AulaPlay"
            className="loading-spinner mx-auto"
          />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Abrindo AulaPlay
          </h1>
          <p className="mt-2 text-sm text-slate-600">{statusMessage}</p>
        </div>
      ) : (
        <div
          role="alert"
          className="w-full rounded-2xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-xl font-bold text-red-800">
            Não foi possível abrir a aula
          </h1>
          <p className="mt-2 text-sm text-slate-700">{errorMessage}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {safeReturnUrl && (
              <a
                href={safeReturnUrl}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Voltar para a Aula
              </a>
            )}
            <Link
              href="/"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Importar manualmente
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

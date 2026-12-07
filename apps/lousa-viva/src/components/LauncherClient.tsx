"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { GameDeck } from "@lousa-viva/contracts";
import {
  buildBookmarkletCode,
  buildBookmarkletHref,
} from "@lousa-viva/stacy-connector";
import type { DemoLessonEntry } from "@/data/demo-lessons";
import { hydrateMatchFromIngest } from "@/lib/match-storage";
import { validatePin } from "@/lib/pin";

interface LauncherClientProps {
  demos: readonly DemoLessonEntry[];
  simulatorEnabled: boolean;
}

export function LauncherClient({
  demos,
  simulatorEnabled,
}: LauncherClientProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [ingestError, setIngestError] = useState<string | null>(null);

  const [textInput, setTextInput] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [pinValue, setPinValue] = useState("");
  const [pinTouched, setPinTouched] = useState(false);
  const [pinInvalid, setPinInvalid] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [copiedConsoleCode, setCopiedConsoleCode] = useState(false);
  const [bookmarkletHint, setBookmarkletHint] = useState(false);

  const pinInputRef = useRef<HTMLInputElement>(null);
  const bookmarkletLinkRef = useRef<HTMLAnchorElement>(null);
  const [bookmarkletHref, setBookmarkletHref] = useState<string>("");
  const [consoleSnippet, setConsoleSnippet] = useState<string>("");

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

  async function handleDemoLaunch(demo: DemoLessonEntry) {
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage(`Preparando "${demo.title}"...`);
    try {
      const response = await fetch("/api/ingest/payload", {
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
        setIngestError(data.message ?? "Não foi possível abrir a aula demo.");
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
      setIngestError("Falha de conexão ao preparar a aula demo.");
      setIsLoading(false);
    }
  }

  async function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIngestError(null);
    setIsLoading(true);
    setLoadingMessage("Extraindo perguntas e montando o jogo...");

    try {
      let response: Response;

      if (selectedFile) {
        const formData = new FormData();
        formData.set("file", selectedFile);
        if (lessonTitle.trim()) {
          formData.set("title", lessonTitle.trim());
        }
        response = await fetch("/api/ingest/document", {
          method: "POST",
          body: formData,
        });
      } else {
        const trimmed = textInput.trim();
        if (!trimmed) {
          setIngestError("Cole o texto/JSON da aula ou selecione um arquivo.");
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
          response = await fetch("/api/ingest/payload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsedJson),
          });
        } else {
          response = await fetch("/api/ingest/document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: trimmed,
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
      }

      router.push(`/lobby/${data.sessionId}`);
    } catch {
      setIngestError("Erro de rede ao importar a aula.");
      setIsLoading(false);
    }
  }

  function syncPinValidity(value: string, announce: boolean) {
    const isValid = validatePin(value) !== null;
    setPinInvalid(!isValid);
    if (!isValid && announce) {
      setLiveAnnouncement(
        "PIN da sala: Erro — Digite exatamente 6 dígitos numéricos.",
      );
    } else if (isValid) {
      setLiveAnnouncement("");
    }
    return isValid;
  }

  function handlePinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPinTouched(true);
    const validPin = validatePin(pinValue);
    if (!validPin) {
      setPinInvalid(true);
      setLiveAnnouncement(
        "PIN da sala: Erro — Digite exatamente 6 dígitos numéricos.",
      );
      pinInputRef.current?.focus();
      return;
    }
    setPinInvalid(false);
    setLiveAnnouncement("");
    router.push(`/j/${validPin}`);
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
    <div className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-800">
            AulaPlay
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Transforme sua aula em jogo em 1 clique
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Escolha uma aula pronta, importe PDF/PowerPoint ou conecte slides do
            navegador (Google Slides, Canva, PowerPoint Online, PDFs e web).
          </p>
        </div>
        {simulatorEnabled && (
          <a
            href="/dev/stacy-simulator"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Simulador de Integração (Dev)
          </a>
        )}
      </header>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 flex items-center gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-5"
        >
          <progress
            aria-label="Preparando jogo no AulaPlay"
            className="loading-spinner shrink-0"
          />
          <div className="flex-1">
            <p className="font-semibold text-indigo-950">{loadingMessage}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <div className="h-2.5 animate-pulse rounded bg-indigo-200" />
              <div className="h-2.5 animate-pulse rounded bg-indigo-200" />
              <div className="h-2.5 animate-pulse rounded bg-indigo-200" />
            </div>
          </div>
        </div>
      )}

      {ingestError && (
        <div
          role="alert"
          className="mb-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <strong className="font-semibold">Não foi possível continuar: </strong>
          {ingestError}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Bloco 1: 4 Aulas Demo */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-xl font-bold text-slate-900">
            1. Testar com Aulas Prontas (Demo)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Clique em qualquer aula abaixo para extrair perguntas e abrir o Lobby
            instantaneamente.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {demos.map((demo) => (
              <button
                key={demo.id}
                type="button"
                disabled={isLoading}
                onClick={() => void handleDemoLaunch(demo)}
                className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 disabled:opacity-60"
              >
                <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">
                  {demo.badge}
                </span>
                <span className="mt-2 text-base font-bold text-slate-900">
                  {demo.title}
                </span>
                <span className="mt-1 text-xs text-slate-600">
                  {demo.description}
                </span>
                <span className="mt-3 text-xs font-semibold text-indigo-700">
                  {demo.questionCount} questões · Abrir em 1 clique →
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Bloco 4: Entrar como Aluno via PIN */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            4. Entrar como Aluno
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Tem o código projetado na lousa? Digite o PIN da sala para participar.
          </p>

          <form onSubmit={handlePinSubmit} noValidate className="mt-5">
            <label
              htmlFor="student-pin"
              className="block text-sm font-semibold text-slate-800"
            >
              PIN da sala
            </label>
            <span id="pin-hint" className="mt-0.5 block text-xs text-slate-500">
              Formato: 6 dígitos numéricos (ex.: 482910)
            </span>
            <input
              ref={pinInputRef}
              id="student-pin"
              name="pin"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={pinValue}
              aria-invalid={pinInvalid ? "true" : "false"}
              aria-describedby={pinInvalid ? "pin-hint pin-error" : "pin-hint"}
              data-error="pin-error"
              onChange={(e) => {
                const next = e.target.value;
                setPinValue(next);
                if (pinTouched) {
                  syncPinValidity(next, false);
                }
              }}
              onBlur={() => {
                setPinTouched(true);
                syncPinValidity(pinValue, true);
              }}
              placeholder="000000"
              className={`pin-input mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-2xl tracking-widest text-slate-900 focus:border-indigo-500 focus:outline-none ${
                pinTouched && pinInvalid ? "user-invalid-fallback" : ""
              }`}
            />
            <div id="pin-error" className="pin-error-msg">
              <span role="img" aria-label="Erro">
                ⚠️
              </span>{" "}
              Digite exatamente 6 dígitos numéricos para entrar na sala.
            </div>

            <button
              type="submit"
              className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Entrar na Sala
            </button>
          </form>

          <div aria-live="polite" className="visually-hidden">
            {liveAnnouncement}
          </div>
        </section>

        {/* Bloco 2: Importar Aula */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-xl font-bold text-slate-900">
            2. Importar Aula (PDF, PPTX, Texto ou JSON)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Envie um arquivo exportado da aula (`.pdf`, `.pptx`, `.txt`, `.json`
            até 15 MB) ou cole o texto/JSON abaixo.
          </p>

          <form onSubmit={handleImportSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="lesson-title"
                  className="block text-sm font-medium text-slate-700"
                >
                  Título da aula (opcional)
                </label>
                <input
                  id="lesson-title"
                  type="text"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="Ex.: Fotossíntese — 7º Ano"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="lesson-file"
                  className="block text-sm font-medium text-slate-700"
                >
                  Arquivo da aula
                </label>
                <input
                  id="lesson-file"
                  type="file"
                  accept=".pdf,.pptx,.txt,.json"
                  onChange={(e) =>
                    setSelectedFile(e.target.files?.[0] ?? null)
                  }
                  className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lesson-text"
                className="block text-sm font-medium text-slate-700"
              >
                Ou cole o texto dos slides / JSON canônico
              </label>
              <textarea
                id="lesson-text"
                rows={4}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Cole aqui o texto dos slides (separados por --- ou Slide N) ou um JSON CanonicalLessonPayload v1.0..."
                className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              {selectedFile ? (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="text-xs font-medium text-slate-600 underline"
                >
                  Remover arquivo ({selectedFile.name})
                </button>
              ) : (
                <span className="text-xs text-slate-500">
                  Suporta até 15 MB para documentos e 512 KB para JSON direto.
                </span>
              )}
              <button
                type="submit"
                disabled={isLoading}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                Importar e Gerar Jogo
              </button>
            </div>
          </form>
        </section>

        {/* Bloco 3: Conectar Slides do Navegador (Extensão MV3 + Favorito/Console) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            3. Conectar Slides do Navegador
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Use direto no <strong>Google Slides</strong>,{" "}
            <strong>Canva</strong>, <strong>PowerPoint Online</strong>,{" "}
            <strong>PDF aberto no Chrome</strong> ou qualquer página de aula:
          </p>

          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
            <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
              Extensão Chrome · AulaPlay
            </span>
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs text-slate-700">
              <li>
                Abra <code>chrome://extensions</code> e ative o{" "}
                <strong>Modo do desenvolvedor</strong>.
              </li>
              <li>
                Clique em <strong>Carregar sem compactação</strong> e selecione{" "}
                <code>packages/stacy-extension/dist</code> (ou extraia o{" "}
                <code>.zip</code> abaixo).
              </li>
              <li>
                Abra seus slides no{" "}
                <strong>Google Slides, PDF, Canva, PowerPoint ou Web</strong> e
                clique no ícone do <strong>AulaPlay</strong> na barra do Chrome.
              </li>
            </ol>
            <a
              href="/downloads/stacy-lousa-extension.zip"
              download="aulaplay-extension.zip"
              className="mt-3 inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              Baixar Extensão AulaPlay (.zip)
            </a>
          </div>

          <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-800">
              Alternativas sem extensão (Console F12 ou Favorito)
            </summary>

            <div className="mt-3 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyConsoleSnippet()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                className="inline-flex cursor-grab items-center justify-center rounded-lg border-2 border-dashed border-indigo-400 bg-indigo-50 px-4 py-2 text-center text-xs font-bold text-indigo-800 hover:bg-indigo-100"
              >
                Abrir no AulaPlay
              </a>

              {bookmarkletHint && (
                <p
                  role="status"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  Nota: se o Chrome ou a política de segurança da página bloquear o favorito{" "}
                  <code>javascript:</code>, use a{" "}
                  <strong>Extensão Chrome</strong> acima ou o{" "}
                  <strong>script de Console (F12)</strong>.
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleCopyBookmarklet()}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedBookmarklet
                  ? "URL copiada! Clique com botão direito na Barra de Favoritos → Adicionar página."
                  : "Copiar URL do Favorito (Bookmarklet)"}
              </button>
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}

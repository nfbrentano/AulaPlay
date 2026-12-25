// @vitest-environment happy-dom
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConnectionNotice,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui";
import {
  RESTORED_NOTICE_MS,
  useConnectionNotice,
} from "@/lib/connection-status";
import { assertListReachedServer } from "@/lib/firebase-client";
import { EXIT_FLOW_DICTIONARY } from "@/lib/exit-flow-i18n";
import {
  auditDictionaryKeyParity,
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
} from "@/lib/i18n";
import {
  AiServiceError,
  MissingAiKeyError,
  toUserMessage,
  UserMessageError,
} from "@/lib/user-message";

const { act, createElement: h } = React;

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

const SRC = resolve(process.cwd(), "src");

/** Screens the user sees; the simulator is a developer tool. */
const SCREENS = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx") && !file.includes("StacySimulator"))
  .map((file) => ({ file, source: readFileSync(join(SRC, file), "utf8") }));

function flatten(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value as object).flatMap(([key, child]) =>
    flatten(child, path ? `${path}.${key}` : key),
  );
}

const TEXTS = {
  "pt-BR": [
    ...flatten(PT_BR_MESSAGES),
    ...flatten(EXIT_FLOW_DICTIONARY["pt-BR"], "exitFlow"),
  ],
  "en-US": [
    ...flatten(EN_US_MESSAGES),
    ...flatten(EXIT_FLOW_DICTIONARY["en-US"], "exitFlow"),
  ],
};

afterEach(() => vi.restoreAllMocks());

describe("estados de tela", () => {
  it("CT02: vazio mostra o texto e a ação", () => {
    const html = renderToString(
      h(EmptyState, {
        title: "Nada aqui",
        description: "Crie o primeiro",
        actions: h("button", null, "Criar"),
      }),
    );
    expect(html).toContain("Nada aqui");
    expect(html).toContain("Crie o primeiro");
    expect(html).toContain("Criar</button>");
  });

  it("erro é anunciado e sempre traz uma ação", () => {
    const html = renderToString(
      h(ErrorState, {
        layout: "page",
        title: "Falhou",
        actions: h("button", null, "Tentar de novo"),
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/<h1[^>]*>Falhou<\/h1>/);
    expect(html).toContain("Tentar de novo");
  });

  it("CT08: carregando só aparece depois de 300ms, com o espaço reservado", () => {
    const html = renderToString(h(LoadingState, { label: "Carregando…" }));
    expect(html).toMatch(/role="status"[^>]*class="state-delayed/);
    expect(html).toContain("Carregando…");

    const css = readFileSync(join(SRC, "app/globals.css"), "utf8");
    expect(css).toMatch(
      /\.state-delayed \{\s*animation: state-appear 300ms step-end backwards;/,
    );
    // `visibility` keeps the space, so nothing jumps when it appears.
    expect(css).toMatch(
      /@keyframes state-appear \{\s*from \{\s*visibility: hidden;/,
    );
  });

  describe("CT03: aviso de conexão", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("avisa a queda, a volta, e some", () => {
      function Probe({ lost }: { lost: boolean }) {
        const state = useConnectionNotice(lost);
        return state && h(ConnectionNotice, { state, children: state });
      }
      const box = document.createElement("div");
      const root = createRoot(box);
      const show = (lost: boolean) =>
        act(() => root.render(h(Probe, { lost })));

      show(false);
      expect(box.textContent).toBe("");
      show(true);
      expect(box.querySelector('[role="status"]')?.textContent).toBe("lost");
      show(false);
      expect(box.textContent).toBe("restored");
      act(() => void vi.advanceTimersByTime(RESTORED_NOTICE_MS));
      expect(box.textContent).toBe("");
      act(() => root.unmount());
    });
  });
});

it("CA03: lista vazia sem conexão é erro, não vazio", () => {
  const list = (docs: unknown[], fromCache: boolean) => () =>
    assertListReachedServer({ docs, metadata: { fromCache } });
  expect(list([], true)).toThrow();
  expect(list([], false)).not.toThrow();
  expect(list([{}], true)).not.toThrow();
});

describe("CT09: mensagem para o usuário", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  const show = (error: unknown, locale: "pt-BR" | "en-US" = "pt-BR") =>
    toUserMessage(error, "FALLBACK", locale);

  it.each([
    new Error("Missing or insufficient permissions."),
    new Error("Firebase não configurado."),
    new Error("Falha de conexão ao chamar o proxy NVIDIA NIM."),
    new Error("A chave GEMINI_API_KEY não está configurada."),
    new Error("Falhou:\n    at run (app.js:10:2)"),
    new TypeError("Não é uma função."),
    { code: "permission-denied" },
    undefined,
  ])("esconde o detalhe interno: %s", (error) => {
    expect(show(error)).toBe("FALLBACK");
  });

  it("mantém as mensagens escritas para o professor, só em português", () => {
    const error = new Error("O arquivo enviado excede o limite máximo de 15 MB.");
    expect(show(error)).toBe(error.message);
    expect(show(error, "en-US")).toBe("FALLBACK");
    expect(show(new UserMessageError("Sign in first."), "en-US")).toBe(
      "Sign in first.",
    );
  });

  it("traduz os erros da IA e registra o original no console", () => {
    const error = new AiServiceError(401, "API key not valid: AIzaXXXX");
    expect(show(error)).toBe(PT_BR_MESSAGES.errors.aiKey);
    expect(show(new AiServiceError(503, "x"), "en-US")).toBe(
      EN_US_MESSAGES.errors.aiBusy,
    );
    expect(show(new MissingAiKeyError())).toBe(PT_BR_MESSAGES.errors.noAiKey);
    expect(console.error).toHaveBeenCalledWith(error);
  });

  it("nenhum componente mostra o erro cru", () => {
    const raw = SCREENS.filter(({ source }) =>
      /(err|error|e)\.message|data\.message \?\?/.test(source),
    ).map(({ file }) => file);
    // Compares a code from our own validation, never shows it.
    expect(raw).toEqual(["components/CompleteSignupClient.tsx"]);
  });
});

describe("voz e tom", () => {
  it("CT06: os dois idiomas têm as mesmas chaves", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual([]);
  });

  it.each([
    ["pt-BR", /quest(ão|ões)|gabarito|dispositivo|participante|sess(ão|ões)\b|tent(e|ar) novamente|com sucesso|\bdecks?\b/i],
    ["en-US", /answer key|participant|successfully|please try|\bsessions?\b|\bmatch(es)?\b(?! (each|flips|with))/i],
  ] as const)("CT06: %s segue o glossário", (locale, forbidden) => {
    const allowed = /^(boards\.memoryNotMatch|completeSignup\.errPasswordMismatch)$/;
    expect(
      TEXTS[locale].filter(([key, text]) => !allowed.test(key) && forbidden.test(text.replace(/\{\w+\}/g, ""))),
    ).toEqual([]);
  });

  it.each(["pt-BR", "en-US"] as const)(
    "CT09: %s não cita serviços internos nem usa três pontos",
    (locale) => {
      // The AI keys tab names providers because the admin picks one.
      const bad = TEXTS[locale].filter(
        ([key, text]) =>
          !key.startsWith("adminAiKeys.") &&
          /firestore|firebase|\bcors\b|\bcoop\b|cloud functions|window\.opener|\.\.\.$/i.test(
            text,
          ),
      );
      expect(bad).toEqual([]);
    },
  );

  it("CT07: nenhum símbolo de texto faz papel de ícone", () => {
    const symbols = /[⚙☰✓✔✕✖★☆⋮↻↺▾▸▴▶◀←→↔]/;
    // Arrows are fine only to name a shortcut key.
    const shortcuts = /^(arena\.hint\w+|boards\.flashRateBelow)$/;
    expect(
      [...TEXTS["pt-BR"], ...TEXTS["en-US"]].filter(
        ([key, text]) => symbols.test(text) && !shortcuts.test(key),
      ),
    ).toEqual([]);
    const files = SCREENS.filter(({ source }) =>
      symbols.test(source.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")),
    ).map(({ file }) => file);
    expect(files).toEqual([]);
  });
});

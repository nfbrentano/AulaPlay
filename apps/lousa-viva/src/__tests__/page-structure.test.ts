import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as React from "react";
import { createElement as h, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

(globalThis as { React?: typeof React }).React = React;

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/",
}));

import NotFound from "@/app/not-found";
import { AuthProvider } from "@/components/AuthProvider";
import { CompleteSignupClient } from "@/components/CompleteSignupClient";
import { DashboardClient } from "@/components/DashboardClient";
import { HistoryClient } from "@/components/HistoryClient";
import { LauncherClient } from "@/components/LauncherClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import { LoginClient } from "@/components/LoginClient";
import { StudentPinEntryClient } from "@/components/StudentPinEntryClient";
import { ThemeProvider } from "@/components/ThemeProvider";
import { PageHeader, PageShell } from "@/components/ui";

function render(element: ReactElement): string {
  return renderToString(
    h(ThemeProvider, null, h(LocaleProvider, null, h(AuthProvider, null, element))),
  );
}

const count = (html: string, tag: string) =>
  html.match(new RegExp(`<${tag}\\b`, "g"))?.length ?? 0;

describe("estrutura de página", () => {
  it.each<[string, () => ReactElement]>([
    ["Início", () => h(LauncherClient, { simulatorEnabled: false })],
    ["Login", () => h(LoginClient, {})],
    ["Concluir cadastro", () => h(CompleteSignupClient)],
    ["Dashboard", () => h(DashboardClient, { initialSessions: [] })],
    ["Histórico", () => h(HistoryClient)],
    ["PIN", () => h(StudentPinEntryClient)],
    ["Página 404", () => h(NotFound)],
  ])("CT01: %s tem um main e um h1", (_name, screen) => {
    const html = render(screen());
    expect(count(html, "main")).toBe(1);
    expect(count(html, "h1")).toBe(1);
  });

  it("o cabeçalho mantém a ordem: voltar, marca, menu e título", () => {
    const html = render(
      h(PageHeader, {
        title: "Título",
        back: { href: "/volta", label: "Voltar ao início", shortLabel: "Início" },
        menu: h("button", null, "Menu"),
      }),
    );
    const order = ['href="/volta"', "AulaPlay", "Menu</button>", "<h1"].map(
      (part) => html.indexOf(part),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
  });

  it("cada largura nomeada vira uma classe", () => {
    for (const width of ["focus", "reading", "panel", "stage"] as const) {
      const html = renderToString(h(PageShell, { width, children: "x" }));
      expect(html).toContain(`max-w-page-${width}`);
      expect(html).toContain("mobile-safe-shell");
      // Target of the "skip to content" link.
      expect(html).toContain('<main id="main"');
    }
  });

  it("telas fora do jogo não definem a própria largura de página", () => {
    for (const file of [
      "AdminClient",
      "CompleteSignupClient",
      "DashboardClient",
      "HistoryClient",
      "LauncherClient",
      "LibraryClient",
      "LobbyClient",
      "LoginClient",
      "ResultsClient",
    ]) {
      const source = readFileSync(
        resolve(process.cwd(), "src/components", `${file}.tsx`),
        "utf8",
      );
      expect(source, file).toContain("<PageShell");
      expect(source, file).not.toContain("<main");
      expect(source, file).not.toMatch(/max-w-(md|5xl|6xl|7xl)\b/);
    }
  });

  it("o menu Opções dos resultados fica ancorado ao próprio botão em tablet e desktop", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/ResultsClient.tsx"),
      "utf8",
    );
    expect(source).toContain('<div className="md:relative">');
    expect(source).toMatch(
      /id="results-options"[\s\S]{0,220}lg:left-0 lg:right-auto/,
    );
  });
});

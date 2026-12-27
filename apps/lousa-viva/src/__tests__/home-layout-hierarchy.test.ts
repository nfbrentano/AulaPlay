import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/",
}));

import { UNIFIED_UPLOAD_ACCEPT } from "@/lib/client-image-ingest";
import { AuthProvider } from "@/components/AuthProvider";
import { LauncherClient } from "@/components/LauncherClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import {
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
  auditDictionaryKeyParity,
} from "@/lib/i18n";

function renderHome(simulatorEnabled: boolean): string {
  return renderToString(
    createElement(
      ThemeProvider,
      null,
      createElement(
        LocaleProvider,
        null,
        createElement(
          AuthProvider,
          null,
          createElement(LauncherClient, { simulatorEnabled }),
        ),
      ),
    ),
  );
}

describe("Home Layout Hierarchy & Visual Disposition (SDD 2026-12-22)", () => {
  it("keeps one h1, one primary action (the sticky submit) and the PIN path in the header", () => {
    const html = renderHome(false);

    expect(html.match(/<h1\b/g) ?? []).toHaveLength(1);
    expect(html).toContain(PT_BR_MESSAGES.launcher.heroTitle);
    // Only the empty deck list links back to the import form.
    expect(html.slice(0, html.indexOf('id="import-heading"'))).not.toContain(
      'href="#import-heading"',
    );

    const headerEnd = html.indexOf("</header>");
    expect(html.indexOf('href="/j"')).toBeLessThan(headerEnd);
    expect(html.indexOf('href="/dashboard"')).toBeLessThan(headerEnd);

    const primaryMatches = html.match(/bg-primary text-on-primary shadow-card/g) ?? [];
    expect(primaryMatches).toHaveLength(1);
    expect(html).toContain("sticky bottom-0");
  });

  it("replaces separate pickers with one unified translated upload button", () => {
    const html = renderHome(false);

    expect(html).toContain(PT_BR_MESSAGES.launcher.uploadBtn);
    expect(html).toMatch(/id="lesson-file"[^>]*class="sr-only"/);
    expect(html.match(/type="file"/g) ?? []).toHaveLength(1);
  });

  it("CT02: keeps Integration Simulator (Dev) out of the professor header and places it in a dedicated dev footer only when enabled", () => {
    const htmlDisabled = renderHome(false);
    expect(htmlDisabled).not.toContain("/dev/stacy-simulator");
    expect(htmlDisabled).not.toContain(PT_BR_MESSAGES.launcher.devAreaLabel);

    const htmlEnabled = renderHome(true);
    const headerEnd = htmlEnabled.indexOf("</header>");
    const simPos = htmlEnabled.indexOf('href="/dev/stacy-simulator"');
    expect(headerEnd).toBeGreaterThan(-1);
    expect(simPos).toBeGreaterThan(headerEnd);
    expect(htmlEnabled).toContain(
      `aria-label="${PT_BR_MESSAGES.launcher.devAreaLabel}"`,
    );
  });

  it("CT03, CT04, CT05 & CT06: collapses extension <details> by default, shows empty states for rooms & decks, and preserves honest heading order without 1./2. numbering", () => {
    const html = renderHome(false);

    // Extension details collapsed by default (no `open` attribute on <details>)
    const detailsOpenMatch = html.match(/<details\b[^>]*\bopen(?:=|[\s>])/);
    expect(detailsOpenMatch).toBeNull();
    expect(html).toContain(PT_BR_MESSAGES.launcher.extensionSummary);
    expect(html).toContain(PT_BR_MESSAGES.launcher.extensionMobileNote);

    // Empty states for active rooms and saved decks
    expect(html).toContain(PT_BR_MESSAGES.launcher.emptyRoomsTitle);
    expect(html).toContain(PT_BR_MESSAGES.launcher.emptyRoomsHint);
    expect(html).toContain(PT_BR_MESSAGES.launcher.emptyDecksTitle);
    expect(html).toContain(PT_BR_MESSAGES.launcher.emptyDecksHint);

    // Honest heading sequence without "1. " / "2. " numbering
    expect(PT_BR_MESSAGES.launcher.section1Title).not.toMatch(/^\d+\./);
    expect(PT_BR_MESSAGES.launcher.section2Title).not.toMatch(/^\d+\./);
    expect(EN_US_MESSAGES.launcher.section1Title).not.toMatch(/^\d+\./);
    expect(EN_US_MESSAGES.launcher.section2Title).not.toMatch(/^\d+\./);

    const idxImport = html.indexOf('id="import-heading"');
    const idxRooms = html.indexOf(PT_BR_MESSAGES.launcher.emptyRoomsTitle);
    const idxDecks = html.indexOf(PT_BR_MESSAGES.launcher.emptyDecksTitle);
    const idxExtension = html.indexOf('id="extension-heading"');
    expect(idxImport).toBeGreaterThan(-1);
    expect(idxRooms).toBeGreaterThan(idxImport);
    expect(idxDecks).toBeGreaterThan(idxRooms);
    expect(idxExtension).toBeGreaterThan(idxDecks);

    // Import limits preserved
    expect(html).toContain(PT_BR_MESSAGES.launcher.uploadLimitsHint);
    expect(html).toContain(`accept="${UNIFIED_UPLOAD_ACCEPT}"`);
  });

  it("CT10 & CA11: preserves 1:1 pt-BR/en-US dictionary parity for all launcher keys", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );
    expect(EN_US_MESSAGES.launcher.heroImportCta).toBeTruthy();
    expect(EN_US_MESSAGES.launcher.devAreaLabel).toBeTruthy();
    expect(EN_US_MESSAGES.launcher.emptyRoomsTitle).toBeTruthy();
    expect(EN_US_MESSAGES.launcher.emptyRoomsHint).toBeTruthy();
    expect(EN_US_MESSAGES.launcher.emptyDecksTitle).toBeTruthy();
    expect(EN_US_MESSAGES.launcher.emptyDecksHint).toBeTruthy();
  });
});

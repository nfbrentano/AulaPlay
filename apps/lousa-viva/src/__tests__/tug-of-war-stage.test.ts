import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameQuestion } from "@lousa-viva/contracts";
import { LocaleProvider } from "@/components/LocaleProvider";
import {
  TugOfWarDualPanels,
  TugOfWarStage,
} from "@/components/TugOfWarStage";
import type { TeamState, TugOfWarState } from "@/lib/game-engine";
import {
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
  auditDictionaryKeyParity,
  formatMessage,
} from "@/lib/i18n";

const LEFT_TEAM: TeamState = {
  id: "team_1",
  name: "Equipe Azul",
  color: "#0369A1",
  score: 200,
  correctCount: 2,
  streak: 1,
  used5050: false,
  used2x: false,
};

const RIGHT_TEAM: TeamState = {
  id: "team_2",
  name: "Equipe Verde",
  color: "#4D7C0F",
  score: 100,
  correctCount: 1,
  streak: 0,
  used5050: false,
  used2x: false,
};

const SAMPLE_QUESTION: GameQuestion = {
  id: "q1",
  type: "multiple_choice",
  prompt: "Qual planeta é conhecido como Planeta Vermelho?",
  options: [
    { id: "A", text: "Vênus" },
    { id: "B", text: "Marte" },
    { id: "C", text: "Júpiter" },
    { id: "D", text: "Saturno" },
  ],
  correctOptionId: "B",
  timeLimitSeconds: 30,
  points: 100,
  confidence: "high",
};

function makeTugState(overrides: Partial<TugOfWarState> = {}): TugOfWarState {
  return {
    position: -1,
    targetPulls: 3,
    lockedTeamIds: [],
    lastWinnerTeamId: null,
    lastOutcome: null,
    ...overrides,
  };
}

describe("TugOfWarStage & TugOfWarDualPanels modern UI (SDD 2026-12-22)", () => {
  const origWindow = globalThis.window;

  afterEach(() => {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: origWindow,
      });
    }
  });

  it("CT02, CT03, CT04, CT05 & CT11: renders >= 20dvh stage, textured SVG rope without '●', segmented momentum bar, large readable fonts and preserved aria-labels", () => {
    const html = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(TugOfWarStage, {
          leftTeam: LEFT_TEAM,
          rightTeam: RIGHT_TEAM,
          tugOfWar: makeTugState({ position: -1, targetPulls: 3 }),
          isRevealed: false,
          theme: "light",
        }),
      ),
    );

    // The field reaches 21dvh on tall screens (1080p) and gives up height
    // first on short ones, so the answer panels never overlap.
    expect(html).toContain("min-h-[clamp(72px,calc(100dvh-680px),21dvh)]");
    // CA03: no raw '●' text character as rope knot; uses SVG rope pattern + directional knot
    expect(html).not.toContain(">●<");
    expect(html).toContain("tug-rope-weave-left");
    expect(html).toContain("tug-rope-weave-right");
    expect(html).toContain('aria-label="Marcador central da corda"');
    // CA03: proportional rope translation (-1/3 * 30 = -10%)
    expect(html).toContain("translateX(-10%)");
    // CA04: segmented momentum bar with remaining distance in both directions
    expect(html).toContain('aria-label="Barra de momentum do Cabo de Guerra"');
    expect(html).toContain("Faltam 2");
    expect(html).toContain("Faltam 4");
    expect(html).toContain("duration-500");
    // CA05: score numbers >= 20px (text-xl / text-2xl) and no sub-14px labels
    expect(html).toContain("text-xl sm:text-2xl");
    expect(html).not.toContain("text-[11px]");
    expect(html).not.toContain("text-xs");
    // CA11: preserved stage aria-label
    expect(html).toContain('aria-label="Campo do Cabo de Guerra"');
  });

  it("CT06: renders round pull banner, timeout/both-wrong banners and single-shot knockout climax", () => {
    const pullHtml = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(TugOfWarStage, {
          leftTeam: LEFT_TEAM,
          rightTeam: RIGHT_TEAM,
          tugOfWar: makeTugState({
            position: -3,
            targetPulls: 3,
            lastWinnerTeamId: "team_1",
            lastOutcome: "pull",
          }),
          isRevealed: true,
          theme: "dark",
        }),
      ),
    );

    expect(pullHtml).toContain("tug-banner-enter");
    expect(pullHtml).toContain("tug-knockout-shake");
    expect(pullHtml).toContain("tug-champion-burst");
    expect(pullHtml).toContain("Campeã!");
    expect(pullHtml).toContain("NOCAUTE");
    expect(pullHtml).toContain("tug-pull-left");
    expect(pullHtml).toContain("tug-stumble");

    const timeoutHtml = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(TugOfWarStage, {
          leftTeam: LEFT_TEAM,
          rightTeam: RIGHT_TEAM,
          tugOfWar: makeTugState({ position: 0, lastOutcome: "timeout" }),
          isRevealed: true,
          theme: "light",
        }),
      ),
    );
    expect(timeoutHtml).toContain("Tempo esgotado! Nenhuma equipe puxou a corda.");

    const bothWrongHtml = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(TugOfWarStage, {
          leftTeam: LEFT_TEAM,
          rightTeam: RIGHT_TEAM,
          tugOfWar: makeTugState({ position: 0, lastOutcome: "both_wrong" }),
          isRevealed: true,
          theme: "light",
        }),
      ),
    );
    expect(bothWrongHtml).toContain(
      "As duas equipes erraram! A corda permaneceu parada.",
    );
  });

  it("CT07 & CT11: renders TugOfWarDualPanels with OPTION_PALETTE, keyboard hints, >=44px targets and focus-visible rings", () => {
    const html = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(TugOfWarDualPanels, {
          leftTeam: LEFT_TEAM,
          rightTeam: RIGHT_TEAM,
          question: SAMPLE_QUESTION,
          selections: { team_1: "B", team_2: "A" },
          eliminatedOptionIds: ["D"],
          tugOfWar: makeTugState({
            lockedTeamIds: ["team_2"],
            lastWinnerTeamId: "team_1",
            lastOutcome: "pull",
          }),
          isRevealed: true,
          theme: "dark",
          onAnswer: vi.fn(),
        }),
      ),
    );

    expect(html).toContain('aria-label="Painéis simultâneos das equipes"');
    expect(html).toContain("1–4");
    expect(html).toContain("7–0");
    expect(html).toContain("pointer-fine-only");
    expect(html).toContain("min-h-[44px]");
    expect(html).toContain("focus-visible:outline");
    expect(html).toContain("Acertou primeiro!");
    expect(html).toContain('aria-label="Equipe Azul — Alternativa B: Marte"');
  });

  it("CT08 & CT09: contains zero hardcoded style hex literals in TugOfWarStage.tsx and defines transform/opacity reduced-motion CSS in globals.css", () => {
    const stageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/TugOfWarStage.tsx"),
      "utf8",
    );
    expect(stageSource).not.toContain("#10B981");
    expect(stageSource).not.toContain("#FACC15");
    expect(stageSource).not.toContain("#0F172A");
    expect(stageSource).not.toContain("#FFFFFF");
    expect(stageSource).not.toMatch(/style=\{\{[^}]*#[0-9a-fA-F]{3,8}/);
    expect(stageSource).not.toContain("rgb(");

    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css).toContain("@keyframes tug-banner-enter");
    expect(css).toContain("@keyframes tug-knockout-shake");
    expect(css).toContain("@keyframes tug-champion-burst");
    expect(css).toContain(".tug-banner-enter");
    expect(css).toContain(".tug-knockout-shake");
    expect(css).toContain(".tug-champion-burst");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.tug-banner-enter,[\s\S]*\.tug-knockout-shake,[\s\S]*\.tug-champion-burst[\s\S]*transition:\s*none\s*!important;[\s\S]*animation:\s*none\s*!important;/,
    );
  });

  it("CT12: resolves every t.boards.* key used by TugOfWarStage/DualPanels in en-US with strict parity and no raw strings", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );

    const stageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/TugOfWarStage.tsx"),
      "utf8",
    );
    const referencedKeys = Array.from(
      new Set(
        Array.from(stageSource.matchAll(/t\.boards\.([a-zA-Z0-9_]+)/g)).map(
          (m) => m[1]!,
        ),
      ),
    );

    expect(referencedKeys.length).toBeGreaterThanOrEqual(18);
    const enBoards = EN_US_MESSAGES.boards as Record<string, string>;
    for (const key of referencedKeys) {
      expect(
        typeof enBoards[key] === "string" && enBoards[key]!.trim().length > 0,
        `Missing en-US translation for t.boards.${key}`,
      ).toBe(true);
    }

    expect(enBoards.tugMomentumAria).toBe("Tug of War momentum bar");
    expect(enBoards.tugRoundBannerAria).toBe("Round result");
    expect(enBoards.tugChampionBadge).toBe("Champion!");
    expect(formatMessage(enBoards.tugRemainingToKnockout!, { count: 2 })).toBe(
      "2 left",
    );
    expect(
      formatMessage(enBoards.tugPullFeedback!, { team: "Equipe Azul" }),
    ).toBe("Equipe Azul answered first and pulled the rope!");
  });
});

import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { describe, expect, it, vi } from "vitest";
import {
  getMemoryCardCoordinate,
  getMemoryCardTextSizeClass,
  getMemoryGridConfig,
  MemoryBoardClient,
} from "@/components/MemoryBoardClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import {
  auditDictionaryKeyParity,
  EN_US_MESSAGES,
  formatMessage,
  PT_BR_MESSAGES,
} from "@/lib/i18n";
import type { MemoryBoardState, MemoryCard } from "@/lib/game-engine";

function makeBoard(overrides: Partial<MemoryBoardState> = {}): MemoryBoardState {
  return {
    cards: [
      {
        id: "c1",
        pairId: "q1",
        face: "question",
        text: "Qual planeta é conhecido como Planeta Vermelho?",
        isFlipped: false,
        isMatched: false,
      },
      {
        id: "c2",
        pairId: "q1",
        face: "answer",
        text: "Marte",
        isFlipped: true,
        isMatched: false,
      },
      {
        id: "c3",
        pairId: "q2",
        face: "question",
        text: "Qual é a fórmula química da água?",
        isFlipped: true,
        isMatched: true,
      },
      {
        id: "c4",
        pairId: "q2",
        face: "answer",
        text: "H2O",
        isFlipped: true,
        isMatched: true,
      },
    ],
    flippedCardIds: ["c2"],
    matchedPairIds: ["q2"],
    currentTeamIndex: 0,
    hidePending: false,
    ...overrides,
  };
}

function makeCards(count: number, textLength: number): MemoryCard[] {
  const sampleText = "A".repeat(textLength);
  return Array.from({ length: count }, (_, idx) => ({
    id: `card-${idx + 1}`,
    pairId: `pair-${Math.floor(idx / 2) + 1}`,
    face: idx % 2 === 0 ? ("question" as const) : ("answer" as const),
    text: `${idx + 1}: ${sampleText}`.slice(0, Math.max(textLength, 4)),
    isFlipped: idx === 0,
    isMatched: false,
  }));
}

describe("Memory Board 3D Flip & Accessibility (SDD 2026-12-22)", () => {
  it("CT01, CT07 & CT08: defines full CSS 3D flip, match pulse keyframes (transform-only) and reduced-motion override in globals.css", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );

    expect(css).toContain(".memory-card-perspective");
    expect(css).toContain("perspective: 1200px;");
    expect(css).toContain(".memory-card-inner");
    expect(css).toContain("transform-style: preserve-3d;");
    expect(css).toContain("grid-template: 1fr / 1fr;");
    expect(css).toContain(".memory-card-inner.memory-card-flipped");
    expect(css).toContain("transform: rotateY(180deg);");
    expect(css).toContain(".memory-card-face");
    expect(css).toContain("grid-area: 1 / 1;");
    expect(css).toContain("backface-visibility: hidden;");
    expect(css).toContain("-webkit-backface-visibility: hidden;");
    expect(css).toContain(".memory-card-front");
    expect(css).toContain("@keyframes memory-match-pulse");
    expect(css).toContain(".memory-card-inner.memory-card-matched");
    expect(css).toContain('.memory-card-perspective[aria-disabled="true"]');
    expect(css).toContain('.memory-card-perspective[data-zoomable="true"]');
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.memory-card-inner,\s*\.memory-card-inner\.memory-card-matched[\s\S]*transition:\s*none\s*!important;[\s\S]*animation:\s*none\s*!important;/,
    );
  });

  it("CT02, CT03, CT04, CT06 & CT11: renders face-down, flipped, matched, and hidePending states preserving focus, coordinates and touch targets", () => {
    const board = makeBoard();
    const html = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(MemoryBoardClient, {
          board,
          teams: [
            { id: "t1", name: "Equipe 1", color: "#4F46E5", score: 200, correctCount: 1 },
            { id: "t2", name: "Equipe 2", color: "#D97706", score: 0, correctCount: 0 },
          ],
          phase: "QUESTION_ACTIVE",
          theme: "light",
          onFlip: vi.fn(),
          onHideCards: vi.fn(),
        }),
      ),
    );

    // Inner span does not carry Tailwind `block` override so CSS grid 1/1 stacking works
    expect(html).not.toContain('class="memory-card-inner block');
    expect(html).toContain("memory-card-perspective");
    expect(html).toContain("memory-card-flipped");
    expect(html).toContain("memory-card-matched");
    expect(html).toContain("memory-card-back");
    expect(html).toContain("memory-card-front");

    // Accessible labels cite coordinate and post-flip state without disabling focus
    expect(html).toContain('aria-label="Card A1, virado para baixo"');
    expect(html).toContain('aria-label="Card A2 — Resposta: Marte"');
    expect(html).toContain(
      'aria-label="Card A3 — ✓ Par encontrado — Pergunta: Qual é a fórmula química da água?"',
    );
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-disabled="false"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).toContain("min-h-[92px]");
    expect(html).toContain("focus-visible:ring-2");

    // Dedicated zoom buttons present on revealed cards with 44px touch targets
    expect(html).toContain('aria-label="Ampliar leitura do card A2"');
    expect(html).toContain('aria-label="Ampliar leitura do card A3"');
    expect(html).toContain('aria-label="Ampliar leitura do card A4"');
    expect(html).not.toContain('aria-label="Ampliar leitura do card A1"');
    expect(html).toContain("h-11 w-11");

    // Pending mismatch state disables card flips safely
    const pendingHtml = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(MemoryBoardClient, {
          board: makeBoard({ hidePending: true }),
          teams: [
            { id: "t1", name: "Equipe 1", color: "#4F46E5", score: 0, correctCount: 0 },
          ],
          phase: "QUESTION_ACTIVE",
          theme: "dark",
          onFlip: vi.fn(),
          onHideCards: vi.fn(),
        }),
      ),
    );
    expect(pendingHtml).toContain("Não combinam — virando de volta…");
    expect(pendingHtml).not.toContain('aria-disabled="false"');
    // Dark theme Arena tokens applied
    expect(pendingHtml).toContain("bg-slate-800 text-slate-100");
    expect(pendingHtml).toContain("bg-indigo-950/85 text-indigo-100");
  });
});

describe("Memory Board Long Texts & Card Coordinates (SDD 2026-12-22)", () => {
  it("CT01 & RNF01: renders full long text (>=120 and >=160 chars) with scaled >=14px typography and zero line-clamp", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/MemoryBoardClient.tsx"),
      "utf8",
    );
    expect(source).not.toContain("line-clamp");

    const prompt120 =
      "Explique por que o ciclo hidrológico depende da energia solar para evaporar a água dos oceanos e formar nuvens na atmosfera terrestre.";
    const prompt170 = `${prompt120} Este processo contínuo sustenta os ecossistemas continentais.`;

    expect(getMemoryCardTextSizeClass("Marte")).toContain("lg:text-lg");
    expect(getMemoryCardTextSizeClass(prompt120)).toBe(
      "text-sm sm:text-[15px] leading-snug",
    );
    expect(getMemoryCardTextSizeClass(prompt170)).toBe("text-sm leading-snug");

    const html = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(MemoryBoardClient, {
          board: makeBoard({
            cards: [
              {
                id: "q1",
                pairId: "p1",
                face: "question",
                text: prompt120,
                isFlipped: true,
                isMatched: false,
              },
              {
                id: "a1",
                pairId: "p1",
                face: "answer",
                text: prompt170,
                isFlipped: false,
                isMatched: false,
              },
            ],
          }),
          teams: [{ id: "t1", name: "Turma", color: "#4F46E5", score: 0, correctCount: 0 }],
          phase: "QUESTION_ACTIVE",
          onFlip: vi.fn(),
          onHideCards: vi.fn(),
        }),
      ),
    );

    expect(html).toContain(prompt120);
    expect(html).toContain(prompt170);
    expect(html).not.toContain("line-clamp");
  });

  it("CT02 & Dialog Safety: includes accessible <dialog> for enlarged reading without flex/block/grid override", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/MemoryBoardClient.tsx"),
      "utf8",
    );
    const dialogMatch = source.match(/<dialog[\s\S]*?className=\{`([^`]+)`\}/);
    expect(dialogMatch).not.toBeNull();
    const classes = dialogMatch![1]!.split(/\s+/);
    expect(classes).not.toContain("flex");
    expect(classes).not.toContain("inline-flex");
    expect(classes).not.toContain("block");
    expect(classes).not.toContain("grid");
    expect(source).toContain("text-xl sm:text-2xl lg:text-3xl");
    expect(source).toContain('closedby: "any"');
  });

  it("CT03, CT04 & CT06: recalculates grid columns for dense long 8-pair boards and assigns unique coordinates per board size", () => {
    const short8Pairs = makeCards(16, 20);
    const shortConfig = getMemoryGridConfig(short8Pairs);
    expect(shortConfig.desktopCols).toBe(4);
    expect(shortConfig.columnsClass).toBe("grid-cols-4");

    const long8Pairs = makeCards(16, 120);
    const longConfig = getMemoryGridConfig(long8Pairs);
    expect(longConfig.hasLongTexts).toBe(true);
    expect(longConfig.isDenseLongBoard).toBe(true);
    expect(longConfig.tabletCols).toBe(4);
    expect(longConfig.desktopCols).toBe(6);
    expect(longConfig.columnsClass).toBe("grid-cols-2 sm:grid-cols-4 lg:grid-cols-6");

    // 6 pairs (12 cards) -> A1..C4 (4 cols)
    const coords12 = Array.from({ length: 12 }, (_, i) =>
      getMemoryCardCoordinate(i, 4),
    );
    expect(coords12).toEqual([
      "A1", "A2", "A3", "A4",
      "B1", "B2", "B3", "B4",
      "C1", "C2", "C3", "C4",
    ]);
    expect(new Set(coords12).size).toBe(12);

    // 8 pairs long (16 cards, 6 desktop cols) -> A1..C4
    const coords16Dense = Array.from({ length: 16 }, (_, i) =>
      getMemoryCardCoordinate(i, longConfig.desktopCols),
    );
    expect(coords16Dense).toEqual([
      "A1", "A2", "A3", "A4", "A5", "A6",
      "B1", "B2", "B3", "B4", "B5", "B6",
      "C1", "C2", "C3", "C4",
    ]);
    expect(new Set(coords16Dense).size).toBe(16);

    // Render 8-pair board with long texts and ensure all 16 unique coordinates render
    const html16 = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(MemoryBoardClient, {
          board: makeBoard({ cards: long8Pairs, flippedCardIds: ["card-1"], matchedPairIds: [] }),
          teams: [{ id: "t1", name: "Turma", color: "#4F46E5", score: 0, correctCount: 0 }],
          phase: "QUESTION_ACTIVE",
          onFlip: vi.fn(),
          onHideCards: vi.fn(),
        }),
      ),
    );
    for (const coord of coords16Dense) {
      expect(html16).toContain(`data-testid="memory-coord-front-${coord}"`);
    }
    expect(html16).not.toContain('data-testid="memory-coord-front-D1"');
  });

  it("CT07: localizes all new memory coordinate and zoom keys in en-US with 1:1 parity and zero raw strings", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );

    const en = EN_US_MESSAGES.boards;
    expect(formatMessage(en.memoryFaceDownAria, { coord: "B3" })).toBe(
      "Card B3, face down",
    );
    expect(
      formatMessage(en.memoryRevealedAria, {
        coord: "A2",
        face: en.memoryAnswerLabel,
        text: "Mars",
      }),
    ).toBe("Card A2 — Answer: Mars");
    expect(
      formatMessage(en.memoryMatchedAria, {
        coord: "C4",
        matched: en.memoryMatchedTag,
        face: en.memoryQuestionLabel,
        text: "Water formula?",
      }),
    ).toBe("Card C4 — ✓ Pair matched — Question: Water formula?");
    expect(formatMessage(en.memoryZoomCardAria, { coord: "B3" })).toBe(
      "Enlarge text for card B3",
    );
    expect(
      formatMessage(en.memoryZoomDialogTitle, {
        coord: "B3",
        face: en.memoryQuestionLabel,
      }),
    ).toBe("Card B3 · Question");
    expect(en.memoryZoomCloseEsc).toBe("Close (Esc)");
    expect(en.memoryZoomMatchedBadge).toBe("Pair matched");

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/MemoryBoardClient.tsx"),
      "utf8",
    );
    expect(source).not.toContain("Virar card");
    expect(source).not.toContain("Ampliar leitura");
    expect(source).not.toContain("Fechar (Esc)");
  });
});

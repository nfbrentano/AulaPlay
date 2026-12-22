import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { describe, expect, it, vi } from "vitest";
import { MemoryBoardClient } from "@/components/MemoryBoardClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import type { MemoryBoardState } from "@/lib/game-engine";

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
    expect(css).toContain(".memory-card-perspective[aria-disabled=\"true\"]");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.memory-card-inner,\s*\.memory-card-inner\.memory-card-matched[\s\S]*transition:\s*none\s*!important;[\s\S]*animation:\s*none\s*!important;/,
    );
  });

  it("CT02, CT03, CT04, CT06 & CT11: renders face-down, flipped, matched, and hidePending states preserving focus and touch targets", () => {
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

    // Accessible labels reflect post-flip states without removing keyboard focus via HTML disabled attr
    expect(html).toContain('aria-label="Card virado para baixo"');
    expect(html).toContain('aria-label="Resposta: Marte"');
    expect(html).toContain('aria-label="✓ Par encontrado — Pergunta: Qual é a fórmula química da água?"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-disabled="false"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).toContain("min-h-[92px]");
    expect(html).toContain("focus-visible:ring-2");

    // Pending mismatch state disables interactions safely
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

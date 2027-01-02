// @vitest-environment happy-dom
import * as React from "react";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameSessionSummary } from "@lousa-viva/contracts/schemas";
import { LocaleProvider } from "@/components/LocaleProvider";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { ResultsClient } from "@/components/ResultsClient";

Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/results/sess_print_test",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "teacher-1", email: "prof@escola.test" },
    loading: false,
    isConfigured: true,
    signOutUser: vi.fn(),
  }),
}));

vi.mock("@/components/ActiveSchoolSelector", () => ({
  useActiveSchool: () => ({
    schools: [{ id: "school-1", name: "Escola Teste" }],
    schoolId: "school-1",
    setSchoolId: vi.fn(),
    loading: false,
    disabled: false,
  }),
  ActiveSchoolSelector: ({ id }: { id?: string }) =>
    createElement(
      "div",
      null,
      createElement("label", { htmlFor: id ?? "active-school" }, "Escola em uso"),
      createElement(
        "select",
        { id: id ?? "active-school", defaultValue: "school-1" },
        createElement("option", { value: "school-1" }, "Escola Teste"),
      ),
    ),
}));

vi.mock("@/lib/teacher-firestore", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/teacher-firestore")>();
  return {
    ...actual,
    loadTeacherMatch: vi.fn().mockResolvedValue(null),
    loadTeacherSession: vi.fn().mockResolvedValue(null),
  };
});

vi.mock("@/lib/admin-firestore", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/admin-firestore")>();
  return {
    ...actual,
    checkIsAdmin: vi.fn().mockResolvedValue(false),
  };
});

function makeAttentionSummary(
  overrides: Partial<GameSessionSummary> = {},
): GameSessionSummary {
  return {
    sessionId: "sess_print_test",
    deckId: "deck_print_test",
    lessonId: "lesson_print_test",
    lessonTitle: "Fotossíntese na Prática",
    subject: "Ciências",
    grade: "6º ano",
    bnccCodes: ["EF06CI05"],
    mode: "qr_live",
    dynamic: "classic",
    overallAccuracy: 50,
    totalParticipants: 2,
    completedAt: "2027-01-01T18:00:00.000Z",
    durationSeconds: 120,
    teamRankings: [
      { rank: 1, teamName: "Equipe Sol", score: 1200, correctCount: 2 },
      { rank: 2, teamName: "Equipe Lua", score: 600, correctCount: 1 },
    ],
    playerRankings: Array.from({ length: 6 }, (_, i) => ({
      playerId: `p${i + 1}`,
      nickname: `Aluno ${i + 1}`,
      teamId: i % 2 === 0 ? "team_1" : "team_2",
      rank: i + 1,
      score: 1200 - i * 100,
      correctCount: 1,
      answeredCount: 2,
      avgResponseMs: 2500,
    })),
    questionStats: [
      {
        questionId: "q1",
        prompt: "Qual gás é liberado na fotossíntese?",
        bnccCode: "EF06CI05",
        correctOptionId: "A",
        correctAnswers: 1,
        totalAnswers: 2,
        accuracyPercent: 50,
        explanation: "As plantas liberam oxigênio (O2).",
      },
      {
        questionId: "q2",
        prompt: "Qual organela realiza a fotossíntese?",
        bnccCode: "EF06CI05",
        correctOptionId: "B",
        correctAnswers: 2,
        totalAnswers: 2,
        accuracyPercent: 100,
      },
    ],
    ...overrides,
  };
}

function getPrintableControls(rootEl: HTMLElement): Element[] {
  const candidates = Array.from(
    rootEl.querySelectorAll("button, input, select, textarea, a[href]"),
  );
  return candidates.filter(
    (el) => !el.closest(".no-print") && !el.closest("dialog:not([open])"),
  );
}

describe("ResultsClient print controls", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function renderResults(summary: GameSessionSummary) {
    await act(async () => {
      root.unmount();
      root = createRoot(container);
      root.render(
        createElement(
          LocaleProvider,
          null,
          createElement(
            PreferencesProvider,
            null,
            createElement(ResultsClient, {
              sessionId: summary.sessionId,
              initialSummary: summary,
              initialSession: null,
            }),
          ),
        ),
      );
    });
  }

  it("CT01/CT02 (CA01, CA02) teams: hides school selector and reinforcement buttons in print while keeping questions and screen controls", async () => {
    await renderResults(makeAttentionSummary());

    // On screen (CA02): school selector and reinforcement buttons are rendered
    const schoolSelect = container.querySelector("#results-active-school");
    expect(schoolSelect).not.toBeNull();
    expect(container.textContent).toContain("Gerar variações de reforço com IA");
    expect(container.textContent).toContain("Qual gás é liberado na fotossíntese?");

    // In print (CA01): no interactive controls outside .no-print
    expect(getPrintableControls(container)).toEqual([]);

    // Attention question article remains printable (outside .no-print)
    const attentionArticle = Array.from(
      container.querySelectorAll("article"),
    ).find((el) =>
      el.textContent?.includes("Qual gás é liberado na fotossíntese?"),
    );
    expect(attentionArticle).toBeDefined();
    expect(attentionArticle?.closest(".no-print")).toBeNull();
  });

  it("CT01/CT02 (CA01, CA02) individual: hides search input, school selector, and reinforcement buttons in print", async () => {
    await renderResults(
      makeAttentionSummary({
        teamRankings: undefined,
      }),
    );

    // On screen (CA02): search input, school selector and reinforcement buttons exist
    expect(container.querySelector('input[type="search"]')).not.toBeNull();
    expect(container.querySelector("#results-active-school")).not.toBeNull();
    expect(container.textContent).toContain("Gerar variações de reforço com IA");

    // In print (CA01): zero interactive controls outside .no-print
    expect(getPrintableControls(container)).toEqual([]);

    // Attention question remains outside .no-print
    const attentionArticle = Array.from(
      container.querySelectorAll("article"),
    ).find((el) =>
      el.textContent?.includes("Qual gás é liberado na fotossíntese?"),
    );
    expect(attentionArticle).toBeDefined();
    expect(attentionArticle?.closest(".no-print")).toBeNull();
  });
});

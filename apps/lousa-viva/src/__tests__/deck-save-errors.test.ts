import type { GameDeck } from "@lousa-viva/contracts";
import { describe, expect, it, vi } from "vitest";

const { setDoc } = vi.hoisted(() => ({ setDoc: vi.fn(async () => {}) }));
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => false })),
  setDoc,
}));
vi.mock("@/lib/firebase-client", async (original) => ({
  ...(await original<typeof import("@/lib/firebase-client")>()),
  isFirebaseClientConfigured: () => true,
  getFirebaseDb: () => ({}),
}));

import { saveTeacherDeck } from "@/lib/teacher-firestore";
import { toUserMessage } from "@/lib/user-message";

function deck(count: number, prompt = "Pergunta?"): GameDeck {
  return {
    deckId: "deck_1",
    lessonId: "lsn_1",
    contentHash: "hash_1",
    title: "Aula",
    metadata: { bnccCodes: [], extractionMode: "deterministic" },
    questions: Array.from({ length: count }, (_, i) => ({
      id: `q${i}`,
      type: "multiple_choice" as const,
      prompt,
      options: [
        { id: "A" as const, text: "a" },
        { id: "B" as const, text: "b" },
      ],
      correctOptionId: "A" as const,
      timeLimitSeconds: 30 as const,
      points: 1000,
      confidence: "high" as const,
    })),
    createdAt: "2026-12-25T12:00:00.000Z",
  };
}

async function failure(input: GameDeck): Promise<string> {
  try {
    await saveTeacherDeck("uid", input, "manual_import");
  } catch (err) {
    return toUserMessage(err, "fallback", "pt-BR");
  }
  return "";
}

describe("saving a deck to the account", () => {
  it("fails loudly instead of saving nothing", async () => {
    expect(await failure(deck(1, "x".repeat(150_000)))).toContain("grande demais");
    expect(await failure(deck(51))).toContain("50 perguntas");
    expect(setDoc).not.toHaveBeenCalled();
  });

  it("saves a deck within the limits", async () => {
    expect(await failure(deck(50))).toBe("");
    expect(setDoc).toHaveBeenCalledOnce();
  });
});

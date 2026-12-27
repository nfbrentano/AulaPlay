import { describe, expect, it } from "vitest";
import type { PublicGameSession } from "@lousa-viva/contracts";
import { filterValidShortAnagramAnswers } from "@/lib/client-ingest";
import { buildGameDeckFromMatchState } from "@/lib/deck-portability";
import {
  buildAnagramState,
  createInitialMatchState,
  gameReducer,
  resolveAnagramTargetText,
} from "@/lib/game-engine";

describe("respostas curtas para Anagrama", () => {
  it("filterValidShortAnagramAnswers aceita só termos curtos, válidos e menores que o original", () => {
    const originals = [
      {
        id: "q1",
        currentText:
          "Ele transcende as amarras temporais tradicionais, não pertencendo nem ao ontem nem ao amanhã.",
      },
      {
        id: "q2",
        currentText: "Processo de produção de glicose pela luz solar nas plantas",
      },
      { id: "q3", currentText: "SOL" },
    ];

    const filtered = filterValidShortAnagramAnswers(originals, [
      { id: "q1", shortAnswer: "  Tempo   Presente " }, // valid
      { id: "q2", shortAnswer: "Uma frase que claramente continua passando muito de vinte e oito letras" }, // too long
      { id: "q3", shortAnswer: "SOL" }, // not shorter
      { id: "q4", shortAnswer: "Extra" }, // unknown id
      { id: "q2", shortAnswer: "A" }, // too short (< 2 letters)
    ]);

    expect([...filtered.entries()]).toEqual([["q1", "Tempo Presente"]]);
  });

  it("UPDATE_QUESTION com targetAnswer atualiza só o Anagrama e preserva as alternativas A–D ao salvar", () => {
    const session: PublicGameSession = {
      sessionId: "sess_anagram_short",
      source: "manual_import",
      createdAt: "2026-12-26T21:00:00.000Z",
      expiresAt: "2026-12-27T21:00:00.000Z",
      gameDeck: {
        deckId: "deck_anagram_short",
        lessonId: "lsn_anagram_short",
        contentHash: "hash_anagram_short",
        title: "Poema",
        metadata: { bnccCodes: [], extractionMode: "deterministic" },
        createdAt: "2026-12-26T21:00:00.000Z",
        questions: [
          {
            id: "q1",
            sourceSlideIndex: 1,
            type: "multiple_choice",
            prompt: "Qual é o tempo central?",
            options: [
              { id: "A", text: "Passado distante" },
              {
                id: "B",
                text: "Ele transcende as amarras temporais tradicionais, não pertencendo nem ao ontem nem ao amanhã.",
              },
              { id: "C", text: "Futuro imaginado" },
              { id: "D", text: "Nenhum tempo" },
            ],
            correctOptionId: "B",
            timeLimitSeconds: 60,
            points: 1000,
            confidence: "high",
          },
        ],
      },
    };

    let state = createInitialMatchState(session);
    state = gameReducer(state, { type: "SET_DYNAMIC", dynamic: "anagram" });
    state = gameReducer(state, {
      type: "UPDATE_QUESTION",
      questionId: "q1",
      patch: { targetAnswer: "TEMPO PRESENTE" },
    });

    const q = state.questions[0]!;
    expect(resolveAnagramTargetText(q)).toBe("TEMPO PRESENTE");
    expect(buildAnagramState(q).targetText).toBe("TEMPO PRESENTE");
    // Multiple-choice option remains intact for other game modes.
    expect(q.options.find((o) => o.id === "B")?.text).toContain(
      "amarras temporais",
    );

    const deck = buildGameDeckFromMatchState(state);
    expect(deck.questions[0]?.targetAnswer).toBe("TEMPO PRESENTE");
  });
});

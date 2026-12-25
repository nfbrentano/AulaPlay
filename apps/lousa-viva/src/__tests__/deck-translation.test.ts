import fs from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

(globalThis as { React?: typeof React }).React = React;

import { afterEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import type { GameDeck, GameQuestion, PublicGameSession } from "@lousa-viva/contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/lobby/sess_translate_test",
}));

import { DeckTranslationModal } from "@/components/DeckTranslationModal";
import { LobbyClient } from "@/components/LobbyClient";
import { LocaleProvider } from "@/components/LocaleProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import {
  buildTranslatedDeckCopy,
  DECK_TRANSLATION_BATCH_SIZE,
  translateDeckClient,
  type TranslateDeckProgress,
} from "@/lib/client-ingest";
import { createInitialMatchState, gameReducer } from "@/lib/game-engine";
import {
  auditDictionaryKeyParity,
  EN_US_MESSAGES,
  PT_BR_MESSAGES,
} from "@/lib/i18n";

function makeSampleQuestion(index: number, overrides: Partial<GameQuestion> = {}): GameQuestion {
  return {
    id: `q_${index}`,
    sourceSlideIndex: index,
    type: "multiple_choice",
    prompt: `Pergunta número ${index} sobre o ciclo da água?`,
    imageUrl: `https://example.com/slide-${index}.png`,
    options: [
      { id: "A", text: `Evaporação ${index}` },
      { id: "B", text: `Condensação ${index}` },
      { id: "C", text: `Precipitação ${index}` },
      { id: "D", text: `Infiltração ${index}` },
    ],
    correctOptionId: "A",
    explanation: `Explicação da questão ${index}.`,
    bnccCode: "EF05CI02",
    timeLimitSeconds: 30,
    points: 1000,
    confidence: "high",
    ...overrides,
  };
}

function makeSampleDeck(questionCount = 2): GameDeck {
  const questions = Array.from({ length: questionCount }, (_, idx) =>
    makeSampleQuestion(idx + 1),
  );
  return {
    deckId: "deck_orig_1",
    lessonId: "lsn_orig_1",
    contentHash: "hash_orig_1",
    title: "Ciclo da Água",
    metadata: {
      subject: "Ciências",
      grade: "5º Ano",
      bnccCodes: ["EF05CI02"],
      extractionMode: "deterministic",
    },
    questions,
    createdAt: "2026-12-22T10:00:00.000Z",
  };
}

function makeGeminiJsonResponse(payload: unknown): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(payload) }],
          },
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Tradução Automática do Baralho (SDD 2026-12-22)", () => {
  it("CT01: traduz campos textuais preservando id, correctOptionId, bnccCode, points, imageUrl, metadata.bnccCodes e ordem sem mutar o original", async () => {
    const original = makeSampleDeck(2);
    original.questions[0] = makeSampleQuestion(1, {
      targetAnswer: "Evaporação",
      targetSentence: "A água evapora com o calor",
    });
    const originalSnapshot = JSON.stringify(original);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeGeminiJsonResponse({
        title: "The Water Cycle",
        questions: [
          {
            id: "q_2",
            prompt: "Question 2 about the water cycle?",
            options: [
              { id: "A", text: "Evaporation 2" },
              { id: "B", text: "Condensation 2" },
              { id: "C", text: "Precipitation 2" },
              { id: "D", text: "Infiltration 2" },
            ],
            correctOptionId: "A",
            explanation: "Explanation for question 2.",
          },
          {
            id: "q_1",
            prompt: "Question 1 about the water cycle?",
            options: [
              { id: "A", text: "Evaporation 1" },
              { id: "B", text: "Condensation 1" },
              { id: "C", text: "Precipitation 1" },
              { id: "D", text: "Infiltration 1" },
            ],
            correctOptionId: "A",
            explanation: "Explanation for question 1.",
            targetAnswer: "Evaporation",
            targetSentence: "Water evaporates with heat",
          },
        ],
      }),
    );

    const translated = await translateDeckClient(original, "Inglês", "AIzaFakeKey123");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain(
      "generativelanguage.googleapis.com",
    );

    // Original must remain strictly unmutated
    expect(JSON.stringify(original)).toBe(originalSnapshot);

    expect(translated.title).toBe("The Water Cycle");
    expect(translated.metadata).toEqual({ ...original.metadata, language: "en" });
    expect(translated.questions.map((q) => q.id)).toEqual(["q_1", "q_2"]);

    expect(translated.questions[0]!.prompt).toBe(
      "Question 1 about the water cycle?",
    );
    expect(translated.questions[0]!.options[0]!.text).toBe("Evaporation 1");
    expect(translated.questions[0]!.explanation).toBe(
      "Explanation for question 1.",
    );
    expect(translated.questions[0]!.targetAnswer).toBe("Evaporation");
    expect(translated.questions[0]!.targetSentence).toBe(
      "Water evaporates with heat",
    );

    expect(translated.questions[0]!.correctOptionId).toBe("A");
    expect(translated.questions[0]!.bnccCode).toBe("EF05CI02");
    expect(translated.questions[0]!.timeLimitSeconds).toBe(30);
    expect(translated.questions[0]!.points).toBe(1000);
    expect(translated.questions[0]!.imageUrl).toBe(
      "https://example.com/slide-1.png",
    );
    expect(translated.questions[0]!.sourceSlideIndex).toBe(1);
  });

  it("CT01 (NVIDIA NIM): aceita ClientAiKey com provider nvidia_nim roteando para /api/ai-proxy", async () => {
    const original = makeSampleDeck(1);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          provider: "nvidia_nim",
          model: "meta/llama-3.3-70b-instruct",
          text: JSON.stringify({
            title: "El Ciclo del Agua",
            questions: [
              {
                id: "q_1",
                prompt: "¿Pregunta 1 sobre el ciclo del agua?",
                options: [
                  { id: "A", text: "Evaporación 1" },
                  { id: "B", text: "Condensación 1" },
                  { id: "C", text: "Precipitación 1" },
                  { id: "D", text: "Infiltración 1" },
                ],
                correctOptionId: "A",
                explanation: "Explicación 1.",
              },
            ],
          }),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const translated = await translateDeckClient(original, "es", {
      apiKey: "nvapi-test-key-1234",
      model: "meta/llama-3.3-70b-instruct",
      provider: "nvidia_nim",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("/api/ai-proxy");
    expect(translated.title).toBe("El Ciclo del Agua");
    expect(translated.questions[0]?.prompt).toBe(
      "¿Pregunta 1 sobre el ciclo del agua?",
    );
  });

  it("CT02: falha com ZodError quando modelo retorna correctOptionId inválido ou campo ausente sem mutar o original", async () => {
    const original = makeSampleDeck(1);
    const snapshot = JSON.stringify(original);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeGeminiJsonResponse({
        title: "Water Cycle",
        questions: [
          {
            id: "q_1",
            prompt: "Translated prompt",
            options: [
              { id: "A", text: "Opt A" },
              { id: "B", text: "Opt B" },
            ],
            correctOptionId: "Z",
          },
        ],
      }),
    );

    await expect(
      translateDeckClient(original, "Inglês", "AIzaFakeKey123"),
    ).rejects.toBeInstanceOf(ZodError);

    expect(JSON.stringify(original)).toBe(snapshot);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      makeGeminiJsonResponse({
        title: "Water Cycle",
        questions: [
          {
            id: "q_1",
            options: [
              { id: "A", text: "Opt A" },
              { id: "B", text: "Opt B" },
              { id: "C", text: "Opt C" },
              { id: "D", text: "Opt D" },
            ],
            correctOptionId: "A",
          },
        ],
      }),
    );

    await expect(
      translateDeckClient(original, "Inglês", "AIzaFakeKey123"),
    ).rejects.toBeInstanceOf(ZodError);

    expect(JSON.stringify(original)).toBe(snapshot);
  });

  it("CT03: cancelamento via AbortController aborta a requisição imediatamente sem retentativas", async () => {
    const original = makeSampleDeck(2);
    const controller = new AbortController();

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((_url, init) => {
        return new Promise((_resolve, reject) => {
          const signal = init?.signal;
          const failAbort = () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          };
          if (signal?.aborted) {
            failAbort();
            return;
          }
          signal?.addEventListener("abort", failAbort, { once: true });
        });
      });

    const promise = translateDeckClient(original, "Inglês", "AIzaFakeKey123", {
      signal: controller.signal,
    });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("CT06: divide baralhos com 40 questões em lotes de 10 preservando ordem e reportando progresso por lote", async () => {
    const original = makeSampleDeck(40);
    const progressEvents: TranslateDeckProgress[] = [];

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          contents?: Array<{ parts?: Array<{ text?: string }> }>;
        };
        const promptText = body.contents?.[0]?.parts?.[0]?.text ?? "";
        const jsonMarker = "Entrada JSON:\n";
        const jsonStr = promptText.slice(
          promptText.indexOf(jsonMarker) + jsonMarker.length,
        );
        const parsedInput = JSON.parse(jsonStr) as {
          title?: string;
          questions: Array<{
            id: string;
            prompt: string;
            options: Array<{ id: string; text: string }>;
            correctOptionId: string;
            explanation?: string;
          }>;
        };

        return makeGeminiJsonResponse({
          ...(parsedInput.title ? { title: `${parsedInput.title} [FR]` } : {}),
          questions: parsedInput.questions.map((q) => ({
            id: q.id,
            prompt: `[FR] ${q.prompt}`,
            options: q.options.map((opt) => ({
              id: opt.id,
              text: `[FR] ${opt.text}`,
            })),
            correctOptionId: q.correctOptionId,
            explanation: q.explanation ? `[FR] ${q.explanation}` : undefined,
          })),
        });
      });

    const translated = await translateDeckClient(
      original,
      "Francês",
      "AIzaFakeKey123",
      {
        onProgress: (p) => progressEvents.push(p),
      },
    );

    expect(DECK_TRANSLATION_BATCH_SIZE).toBe(10);
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    expect(translated.questions).toHaveLength(40);
    expect(translated.questions.map((q) => q.id)).toEqual(
      original.questions.map((q) => q.id),
    );
    expect(translated.questions[39]?.prompt).toContain("[FR]");
    expect(progressEvents[0]).toEqual({
      completedQuestions: 0,
      totalQuestions: 40,
      currentBatch: 1,
      totalBatches: 4,
    });
    expect(progressEvents.at(-1)).toEqual({
      completedQuestions: 40,
      totalQuestions: 40,
      currentBatch: 4,
      totalBatches: 4,
    });
  });

  it("CT05 & CA04: buildTranslatedDeckCopy gera novos identificadores com sufixo (EN)/(ES)/(FR) e reducer atualiza MatchState mantendo IDs", () => {
    const deck = makeSampleDeck(3);
    const copy = buildTranslatedDeckCopy(
      { ...deck, title: "Water Cycle" },
      "en",
    );

    expect(copy.deckId).not.toBe(deck.deckId);
    expect(copy.lessonId).not.toBe(deck.lessonId);
    expect(copy.contentHash).not.toBe(deck.contentHash);
    expect(copy.title).toBe("Water Cycle (EN)");
    expect(copy.metadata.bnccCodes).toEqual(["EF05CI02"]);

    const copyNoDup = buildTranslatedDeckCopy(
      { ...deck, title: "Ciclo del Agua (ES)" },
      "es",
    );
    expect(copyNoDup.title).toBe("Ciclo del Agua (ES)");

    const session: PublicGameSession = {
      sessionId: "sess_translate_test",
      source: "demo",
      createdAt: "2026-12-22T10:00:00.000Z",
      expiresAt: "2026-12-22T14:00:00.000Z",
      gameDeck: deck,
    };
    const state = createInitialMatchState(session);
    const updated = gameReducer(state, {
      type: "REPLACE_TRANSLATED_DECK",
      title: "Water Cycle",
      questions: deck.questions.map((q, idx) => ({
        ...q,
        prompt: `Translated ${idx + 1}`,
      })),
    });

    expect(updated.sessionId).toBe(state.sessionId);
    expect(updated.deckId).toBe(state.deckId);
    expect(updated.lessonId).toBe(state.lessonId);
    expect(updated.lessonTitle).toBe("Water Cycle");
    expect(updated.questions[0]?.prompt).toBe("Translated 1");
    expect(updated.questions[0]?.enabled).toBe(true);
  });

  it("CT04, CA04 & i18n: renderiza botão no LobbyClient, modal de prévia com 3 questões e mantém paridade PT-BR/EN-US", () => {
    expect(auditDictionaryKeyParity(PT_BR_MESSAGES, EN_US_MESSAGES)).toEqual(
      [],
    );
    expect(PT_BR_MESSAGES.lobby.translateNoKeyWarning).toBe(
      "Para traduzir, é preciso uma chave de IA ativa. Cadastre em Admin ou fale com o administrador.",
    );

    const deck = makeSampleDeck(5);
    const session: PublicGameSession = {
      sessionId: "sess_translate_test",
      source: "demo",
      createdAt: "2026-12-22T10:00:00.000Z",
      expiresAt: "2026-12-22T14:00:00.000Z",
      gameDeck: deck,
    };

    const lobbyHtml = renderToString(
      createElement(
        LocaleProvider,
        null,
        createElement(
          ThemeProvider,
          null,
          createElement(LobbyClient, {
            sessionId: "sess_translate_test",
            initialSession: session,
          }),
        ),
      ),
    );
    expect(lobbyHtml).toContain("Traduzir baralho");
    expect(lobbyHtml).toContain("Revisar perguntas (5)");

    const modalHtml = renderToString(
      createElement(DeckTranslationModal, {
        open: true,
        translatedDeck: deck,
        targetLanguageLabel: PT_BR_MESSAGES.lobby.translateLangEn,
        savingMode: null,
        saveError: null,
        canSaveNewLesson: true,
        t: PT_BR_MESSAGES,
        onSaveAsNew: vi.fn(),
        onReplaceCurrent: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    expect(modalHtml).toContain("Pergunta número 1");
    expect(modalHtml).toContain("Pergunta número 2");
    expect(modalHtml).toContain("Pergunta número 3");
    expect(modalHtml).not.toContain("Pergunta número 4");
    expect(modalHtml).toContain("+ 2 pergunta(s)");
    expect(modalHtml).toContain("Salvar como novo baralho");
    expect(modalHtml).toContain("Substituir baralho atual");

    const modalEnHtml = renderToString(
      createElement(DeckTranslationModal, {
        open: true,
        translatedDeck: deck,
        targetLanguageLabel: EN_US_MESSAGES.lobby.translateLangEn,
        savingMode: null,
        saveError: null,
        canSaveNewLesson: true,
        t: EN_US_MESSAGES,
        onSaveAsNew: vi.fn(),
        onReplaceCurrent: vi.fn(),
        onClose: vi.fn(),
      }),
    );
    expect(modalEnHtml).toContain("Save as new deck");
    expect(modalEnHtml).toContain("Replace current deck");

    const lobbySource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    expect(lobbySource).toContain('href="/admin"');
    expect(lobbySource).toContain("getActiveAiKeyForTeacher");
  });
});

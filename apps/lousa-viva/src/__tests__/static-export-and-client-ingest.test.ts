import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildApiUrl,
  generateReinforcementQuestionsWithKeyClient,
  ingestCanonicalPayloadClient,
  ingestDeckClient,
  ingestDocumentFileClient,
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  ingestUnknownJsonClient,
  regenerateSingleQuestionWithKeyClient,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
} from "@/lib/client-ingest";
import {
  buildGameDeckFromMatchState,
  exportGameDeckToJson,
  parseImportedGameDeckJson,
} from "@/lib/deck-portability";
import { createInitialMatchState } from "@/lib/game-engine";
import {
  findAvailableRoomPin,
  getQrLiveDisplayedOptions,
  resolveQrLiveDeck,
} from "@/lib/realtime-client";
import { resolveDynamicRouteParam } from "@/lib/route-params";
import { TeacherAccountDisabledError } from "@/lib/teacher-firestore";

const ORIGINAL_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT;
const ORIGINAL_API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL;

afterEach(() => {
  if (ORIGINAL_STATIC === undefined) {
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
  } else {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = ORIGINAL_STATIC;
  }
  if (ORIGINAL_API_BASE === undefined) {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  } else {
    process.env.NEXT_PUBLIC_API_BASE_URL = ORIGINAL_API_BASE;
  }
});

describe("Static export client-side ingest & Firebase Hosting config", () => {
  it("toggles client-side ingest when NEXT_PUBLIC_STATIC_EXPORT=true without BFF", () => {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = "true";
    delete process.env.NEXT_PUBLIC_API_BASE_URL;

    expect(shouldUseClientSideIngest()).toBe(true);
    expect(buildApiUrl("/api/ingest/vision")).toBe("/api/ingest/vision");

    process.env.NEXT_PUBLIC_API_BASE_URL = "https://bff.aulaplay.example.com/";
    expect(shouldUseClientSideIngest()).toBe(false);
    expect(buildApiUrl("/api/ingest/vision")).toBe(
      "https://bff.aulaplay.example.com/api/ingest/vision",
    );
  });

  it("CT05: exposes clear PT-BR guidance message when vision capture has no BFF or AI key", () => {
    expect(STATIC_VISION_GUIDANCE_MESSAGE).toContain("/admin");
    expect(STATIC_VISION_GUIDANCE_MESSAGE).toContain(".pptx");
    expect(STATIC_VISION_GUIDANCE_MESSAGE).not.toContain("Aulas Demo");
  });

  it("extracts questions from slide images using Gemini key (with markdown fence resilience)", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: [
                      "```json",
                      JSON.stringify({
                        title: "Ciclo da Água",
                        questions: [
                          {
                            prompt: "Qual processo transforma água líquida em vapor?",
                            options: ["Condensação", "Evaporação", "Precipitação", "Infiltração"],
                            correctIndex: 1,
                            explanation: "O calor do sol promove a evaporação.",
                          },
                        ],
                      }),
                      "```",
                    ].join("\n"),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await ingestSlideImagesWithKeyClient(
      [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/" }],
      { apiKey: "AIzaSyTestKey123456", model: "gemini-3.5-flash-lite", targetCount: 4 },
    );

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Ciclo da Água");
    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("B");
    fetchMock.mockRestore();
  });

  it("extracts questions from slide images when Gemini returns pure JSON without markdown fence", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Sistema Solar",
                      questions: [
                        {
                          prompt: "Qual é o maior planeta do Sistema Solar?",
                          options: ["Terra", "Marte", "Júpiter", "Vênus"],
                          correctIndex: 2,
                          explanation: "Júpiter é o maior planeta do Sistema Solar.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await ingestSlideImagesWithKeyClient(
      [{ dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" }],
      { apiKey: "AIzaSyTestKey123456", model: "gemini-3.5-flash-lite", targetCount: 4 },
    );

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Sistema Solar");
    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("C");
    fetchMock.mockRestore();
  });

  it("surfaces detailed Gemini API error messages when request fails", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { message: "API key not valid" } }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      ingestSlideImagesWithKeyClient(
        [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/" }],
        { apiKey: "invalid_key_123", model: "gemini-3.5-flash-lite" },
      ),
    ).rejects.toThrow("API key not valid");
    fetchMock.mockRestore();
  });

  it("extracts a GameDeck and PublicGameSession from plain text in browser mode", async () => {
    const sampleText = [
      "Fotossíntese — 7º Ano",
      "A fotossíntese é o processo pelo qual plantas produzem glicose usando luz solar, água e gás carbônico.",
      "",
      "Questão 1: Qual organela celular realiza a fotossíntese nas plantas?",
      "A) Mitocôndria",
      "B) Cloroplasto",
      "C) Ribossomo",
      "D) Lisossomo",
      "Resposta: B",
    ].join("\n");

    const result = await ingestPlainTextClient(sampleText, {
      targetCount: 4,
      titleOverride: "Fotossíntese",
    });

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Fotossíntese");
    expect(result.gameDeck.questions.length).toBeGreaterThanOrEqual(1);
    expect(result.publicSession.gameDeck.deckId).toBe(result.gameDeck.deckId);

    const reopened = ingestDeckClient(result.gameDeck);
    expect(reopened.sessionId).not.toBe(result.sessionId);
    expect(reopened.publicSession.gameDeck.title).toBe("Fotossíntese");
  });

  it("ingests canonical lesson payload JSON client-side", async () => {
    const result = await ingestCanonicalPayloadClient(
      {
        schemaVersion: "1.0",
        source: "manual_import",
        lesson: {
          id: "lsn_client_1",
          title: "Frações Equivalentes",
          subject: "Matemática",
          grade: "5º Ano",
          language: "pt-BR",
        },
        slides: [
          {
            index: 1,
            kind: "quiz",
            title: "Frações",
            bodyText: "Qual fração é equivalente a 1/2?",
            structuredQuiz: {
              question: "Qual fração é equivalente a 1/2?",
              options: ["1/3", "2/4", "3/5", "4/9"],
              correctIndex: 1,
            },
          },
        ],
      },
      { targetCount: 4 },
    );

    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("B");
  });

  it("resolves dynamic route params from static placeholder when pathname is absent", () => {
    expect(
      resolveDynamicRouteParam("sess_123", "session", /^\/lobby\/([^/]+)/, null),
    ).toBe("sess_123");
    expect(
      resolveDynamicRouteParam("session", "session", /^\/lobby\/([^/]+)/, null),
    ).toBe("");
    expect(
      resolveDynamicRouteParam("482910", "000000", /^\/j\/([^/]+)/, null),
    ).toBe("482910");
    expect(
      resolveDynamicRouteParam(
        "session",
        "session",
        /^\/lobby\/([^/]+)/,
        "/lobby/sess_123",
      ),
    ).toBe("sess_123");
  });

  it("CT07: validates firebase.json hosting rewrites/headers and extension manifest permissions", () => {
    const repoRoot = path.resolve(process.cwd(), "..", "..");
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "firebase.json"), "utf8"),
    ) as {
      hosting?: {
        public?: string;
        cleanUrls?: boolean;
        rewrites?: Array<{ source: string; destination: string }>;
        headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
    };

    expect(firebaseJson.hosting?.public).toBe("apps/lousa-viva/out");
    expect(firebaseJson.hosting?.cleanUrls).toBe(true);
    expect(firebaseJson.hosting?.rewrites).toEqual(
      expect.arrayContaining([
        { source: "/lobby/**", destination: "/lobby/session.html" },
        { source: "/play/**", destination: "/play/session.html" },
        { source: "/results/**", destination: "/results/session.html" },
        { source: "/j/**", destination: "/j/000000.html" },
      ]),
    );

    const manifest = JSON.parse(
      fs.readFileSync(
        path.join(repoRoot, "packages", "stacy-extension", "src", "manifest.json"),
        "utf8",
      ),
    ) as { host_permissions?: string[] };
    expect(manifest.host_permissions).toContain("https://aulaplay-web.web.app/*");
    expect(manifest.host_permissions).toContain("https://aulaplay-web.firebaseapp.com/*");

    const workflow = fs.readFileSync(
      path.join(repoRoot, ".github", "workflows", "firebase-deploy.yml"),
      "utf8",
    );
    expect(workflow).toContain("aulaplay-web");
    expect(workflow).toContain("scan-static-secrets.mjs");
    expect(workflow).toContain("firestore:rules,firestore:indexes,hosting");
  });

  it("RF03 (CA05): uses Gemini AI key on plain text ingest and falls back gracefully with aiWarning on Gemini error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Fotossíntese",
                      questions: [
                        {
                          prompt: "Qual gás as plantas absorvem na fotossíntese?",
                          options: ["CO2", "O2", "Hélio", "Metano"],
                          correctIndex: 0,
                          explanation: "As plantas usam CO2 e água.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

    const sampleLessonText = [
      "Fotossíntese e Respiração Celular",
      "A fotossíntese converte energia luminosa em energia química na presença de clorofila.",
      "",
      "Cloroplastos e Estômatos",
      "Os estômatos regulam a troca gasosa de gás carbônico e oxigênio nas folhas.",
    ].join("\n");

    try {
      const aiResult = await ingestPlainTextClient(sampleLessonText, {
        targetCount: 4,
        aiKey: { apiKey: "fake-key", model: "gemini-2.5-flash" },
      });
      expect(aiResult.gameDeck.metadata.extractionMode).toBe("ai_generated");
      expect(aiResult.gameDeck.questions[0]?.prompt).toContain("gás");
      expect(aiResult.aiWarning).toBeUndefined();

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 500,
          json: async () => ({ error: { message: "Quota exhausted" } }),
        }),
      );

      const fallbackResult = await ingestPlainTextClient(sampleLessonText, {
        targetCount: 4,
        aiKey: { apiKey: "fake-key", model: "gemini-2.5-flash" },
      });
      expect(fallbackResult.gameDeck.questions.length).toBeGreaterThan(0);
      expect(fallbackResult.aiWarning).toContain("A IA está ocupada agora");
      expect(fallbackResult.aiWarning).not.toContain("Quota exhausted");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("RF01 (CA01, CA02) & RF04 (CA06): resolveQrLiveDeck reconstructs deck from matchState without initialSession and TeacherAccountDisabledError formats error", () => {
    const { publicSession } = ingestDeckClient(
      {
        deckId: "deck_qr_static",
        lessonId: "lsn_qr_static",
        contentHash: "e".repeat(64),
        title: "Quiz QR Estático",
        metadata: {
          subject: "Matemática",
          grade: "8º Ano",
          bnccCodes: ["EF08MA01"],
          extractionMode: "deterministic",
        },
        questions: [
          {
            id: "q1",
            type: "true_false",
            prompt: "2 + 2 = 4",
            options: [
              { id: "A", text: "Verdadeiro" },
              { id: "B", text: "Falso" },
            ],
            correctOptionId: "A",
            timeLimitSeconds: 20,
            points: 1000,
            confidence: "high",
          },
          {
            id: "q2",
            type: "multiple_choice",
            prompt: "Pergunta desabilitada",
            options: [
              { id: "A", text: "1" },
              { id: "B", text: "2" },
              { id: "C", text: "3" },
              { id: "D", text: "4" },
            ],
            correctOptionId: "A",
            timeLimitSeconds: 30,
            points: 1000,
            confidence: "high",
          },
        ],
        createdAt: "2026-12-14T12:00:00.000Z",
      },
      { source: "demo" },
    );
    const initial = createInitialMatchState(publicSession);
    initial.questions[1]!.enabled = false;

    const resolvedDeck = resolveQrLiveDeck({
      initialSession: null,
      matchState: initial,
    });
    expect(resolvedDeck).not.toBeNull();
    expect(resolvedDeck?.title).toBe("Quiz QR Estático");
    expect(resolvedDeck?.questions).toHaveLength(1);
    expect(resolvedDeck?.questions[0]?.options).toHaveLength(2);
    expect("enabled" in (resolvedDeck?.questions[0] ?? {})).toBe(false);

    const err = new TeacherAccountDisabledError();
    expect(err.name).toBe("TeacherAccountDisabledError");
    expect(err.message).toContain("desativada");
  });

  it("CT01 & CT02: skips occupied PINs via findAvailableRoomPin and preserves 2 options on getQrLiveDisplayedOptions", async () => {
    const candidates = ["111111", "222222", "333333"];
    let cursor = 0;
    const lookupRoom = vi
      .fn()
      .mockResolvedValueOnce({ pin: "111111", hostUid: "other_1" })
      .mockResolvedValueOnce({ pin: "222222", hostUid: "other_2" })
      .mockResolvedValueOnce(null);

    const freePin = await findAvailableRoomPin({
      generatePin: () => candidates[cursor++]!,
      lookupRoom,
      maxAttempts: 5,
    });
    expect(freePin).toBe("333333");
    expect(lookupRoom).toHaveBeenCalledTimes(3);

    const exhaustedPin = await findAvailableRoomPin({
      generatePin: () => "999999",
      lookupRoom: async () => ({ pin: "999999" }),
      maxAttempts: 3,
    });
    expect(exhaustedPin).toBeNull();

    const tfOpts = getQrLiveDisplayedOptions({
      id: "q_tf",
      prompt: "Verdadeiro ou Falso",
      options: [
        { id: "A", text: "Verdadeiro" },
        { id: "B", text: "Falso" },
      ],
      correctOptionId: "A",
      timeLimitSeconds: 20,
      deadlineMs: Date.now() + 20_000,
    });
    expect(tfOpts).toHaveLength(2);
    expect(tfOpts.map((o) => o.id)).toEqual(["A", "B"]);
  });

  it("CT04 (.pptx): parses PPTX slides in browser and invokes Gemini key when provided", async () => {
    const zip = new JSZip();
    zip.file(
      "ppt/presentation.xml",
      '<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
    );
    zip.file(
      "ppt/slides/slide1.xml",
      '<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Ciclo da Água</a:t></a:r></a:p><a:p><a:r><a:t>A evaporação ocorre quando o calor solar transforma água líquida em vapor na atmosfera.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>',
    );
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const pptxFile = new File([Buffer.from(bytes)], "ciclo-agua.pptx", {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Ciclo da Água",
                      questions: [
                        {
                          prompt: "Qual processo transforma água líquida em vapor?",
                          options: [
                            "Evaporação",
                            "Solidificação",
                            "Fusão",
                            "Sublimação inversa",
                          ],
                          correctIndex: 0,
                          explanation: "A energia solar promove a evaporação.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

    try {
      const result = await ingestDocumentFileClient(pptxFile, {
        targetCount: 4,
        aiKey: { apiKey: "fake-key", model: "gemini-2.5-flash" },
      });
      expect(result.gameDeck.metadata.extractionMode).toBe("ai_generated");
      expect(result.gameDeck.questions[0]?.prompt).toContain("Evaporação".length > 0 ? "vapor" : "");
      expect(result.aiWarning).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("CT03 & CT04 (.aulaplay.json): exports valid GameDeck without PII, rejects malformed JSON, and regenerates/reinforces questions with Gemini", async () => {
    const initial = createInitialMatchState(
      ingestDeckClient(
        {
          deckId: "deck_orig",
          lessonId: "lsn_orig",
          contentHash: "a".repeat(64),
          title: "Frações e Decimais",
          metadata: {
            subject: "Matemática",
            grade: "6º Ano",
            bnccCodes: ["EF06MA07"],
            extractionMode: "deterministic",
          },
          questions: [
            {
              id: "q1",
              type: "multiple_choice",
              prompt: "Quanto é 1/2 em decimal?",
              options: [
                { id: "A", text: "0,5" },
                { id: "B", text: "0,2" },
                { id: "C", text: "1,5" },
                { id: "D", text: "2,0" },
              ],
              correctOptionId: "A",
              explanation: "Dividir 1 por 2 resulta em 0,5.",
              bnccCode: "EF06MA07",
              timeLimitSeconds: 30,
              points: 1000,
              confidence: "high",
            },
          ],
          createdAt: "2026-12-14T12:00:00.000Z",
        },
        { source: "manual_import" },
      ).publicSession,
    );

    const builtDeck = buildGameDeckFromMatchState(initial, { asCopy: true });
    expect(builtDeck.deckId).not.toBe("deck_orig");
    expect(builtDeck.title).toContain("(Cópia)");

    const exportedJson = exportGameDeckToJson(builtDeck);
    const parsedOk = parseImportedGameDeckJson(JSON.parse(exportedJson));
    expect(parsedOk.ok).toBe(true);
    if (parsedOk.ok) {
      expect(parsedOk.gameDeck.questions[0]?.bnccCode).toBe("EF06MA07");
      expect(parsedOk.gameDeck.questions[0]?.explanation).toContain("0,5");
    }

    const roundTripSession = await ingestUnknownJsonClient(
      JSON.parse(exportedJson),
    );
    expect(roundTripSession.gameDeck.questions).toHaveLength(1);

    const invalidResult = parseImportedGameDeckJson({
      deckId: "broken",
      title: "Sem questões",
      questions: [],
    });
    expect(invalidResult.ok).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Frações e Decimais",
                      questions: [
                        {
                          prompt: "Qual número decimal equivale a 3/4?",
                          options: ["0,75", "0,25", "0,5", "1,25"],
                          correctIndex: 0,
                          explanation: "3 dividido por 4 é igual a 0,75.",
                          bnccCode: "EF06MA07",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

    try {
      const regenerated = await regenerateSingleQuestionWithKeyClient(
        builtDeck.questions[0]!,
        builtDeck.title,
        { apiKey: "fake-key", model: "gemini-2.5-flash" },
      );
      expect(regenerated.id).toBe(builtDeck.questions[0]!.id);
      expect(regenerated.prompt).toContain("3/4");

      const reinforced = await generateReinforcementQuestionsWithKeyClient(
        [
          {
            questionId: "q1",
            prompt: "Quanto é 1/2 em decimal?",
            correctOptionId: "A",
            bnccCode: "EF06MA07",
            totalAnswers: 10,
            correctAnswers: 4,
            accuracyPercent: 40,
          },
        ],
        "Frações",
        { apiKey: "fake-key", model: "gemini-2.5-flash" },
      );
      expect(reinforced).toHaveLength(1);
      expect(reinforced[0]?.prompt).toContain("3/4");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildPayloadFromPlainText,
  generateReinforcementQuestionsWithKeyClient,
  ingestCanonicalPayloadClient,
  ingestDocumentFileClient,
  ingestPlainTextClient,
  regenerateSingleQuestionWithKeyClient,
} from "@/lib/client-ingest";
import { parseDocumentWithOptionalQuestions } from "@/lib/document-parser";
import {
  browserFactPersistence,
  loadDeckFactBankSummary,
  resetMemoryFactPersistenceForTests,
} from "@/lib/fact-store-idb";

function createLargePayload(slideCount = 120) {
  return {
    schemaVersion: "1.0" as const,
    source: "manual_import" as const,
    lesson: {
      id: "lsn_large_web_120",
      title: "História Geral Completa",
      subject: "História",
      grade: "9º Ano",
      bnccCodes: ["EF09HI01"],
      language: "pt-BR" as const,
    },
    slides: Array.from({ length: slideCount }, (_, idx) => {
      const n = idx + 1;
      const milestone =
        n <= 40
          ? "Primeira República e Economia Cafeeira"
          : n <= 80
            ? "Era Vargas, CLT e Industrialização"
            : "Redemocratização e Constituição Cidadã de 1988";
      return {
        index: n,
        kind: (n === 1 ? "cover" : "content") as "cover" | "content",
        title: `Tópico ${n}: ${milestone}`,
        bodyText: `No slide ${n}, analisamos ${milestone}. Este trecho detalha transformações políticas, econômicas e sociais fundamentais do período ${n} no Brasil contemporâneo.`,
      };
    }),
  };
}

async function buildSyntheticPptxFile(slideCount: number): Promise<File> {
  const zip = new JSZip();
  const rels: string[] = [];
  const sldIds: string[] = [];

  for (let i = 1; i <= slideCount; i += 1) {
    rels.push(
      `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i}.xml"/>`,
    );
    sldIds.push(`<p:sldId id="${255 + i}" r:id="rId${i}"/>`);
    zip.file(
      `ppt/slides/slide${i}.xml`,
      `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Slide ${i}: Conteúdo pedagógico sobre energia renovável ${i}</a:t></a:r></a:p><a:p><a:r><a:t>Fato detalhado ${i}: turbinas eólicas e painéis fotovoltaicos reduzem emissões de carbono.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
    );
  }

  zip.file(
    "ppt/presentation.xml",
    `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst>${sldIds.join("")}</p:sldIdLst></p:presentation>`,
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/relationships">${rels.join("")}</Relationships>`,
  );

  const bytes = await zip.generateAsync({ type: "arraybuffer" });
  return new File([bytes], "aula-grande-120.pptx", {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  resetMemoryFactPersistenceForTests();
});

describe("Banco Vetorial de Fatos no cliente (arquivos grandes)", () => {
  it("CT01 & CA01: indexes 120-slide file (>40k chars) and retrieves balanced facts across start, middle, and end without 26k cutoff", async () => {
    const capturedPrompts: string[] = [];
    const progressMessages: string[] = [];

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          requests?: unknown[];
          contents?: Array<{ parts?: Array<{ text?: string }> }>;
        };

        if (url.includes(":batchEmbedContents")) {
          const count = body.requests?.length ?? 0;
          return new Response(
            JSON.stringify({
              embeddings: Array.from({ length: count }, (_, idx) => ({
                values: [0.9, (idx % 7) * 0.1 + 0.1, 0.25],
              })),
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes(":embedContent")) {
          return new Response(
            JSON.stringify({ embedding: { values: [0.9, 0.4, 0.25] } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        const promptText = body.contents?.[0]?.parts?.[0]?.text ?? "";
        capturedPrompts.push(promptText);

        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: "História Geral Completa",
                        questions: [
                          {
                            sourceSlideIndex: 115,
                            prompt:
                              "Qual marco histórico consolidou a Redemocratização em 1988?",
                            options: [
                              "Constituição Cidadã",
                              "Ato Institucional nº 5",
                              "Estado Novo",
                              "Encilhamento",
                            ],
                            correctIndex: 0,
                            explanation:
                              "Conforme o slide 115, a Constituição de 1988 consolidou a redemocratização.",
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
        );
      });

    const result = await ingestCanonicalPayloadClient(createLargePayload(120), {
      targetCount: 4,
      aiKey: { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
      onProgress: (msg) => progressMessages.push(msg),
    });

    expect(fetchSpy).toHaveBeenCalled();
    expect(result.factBankStats?.totalFacts).toBeGreaterThanOrEqual(120);
    expect(result.factBankStats?.embeddingModel).toBe("gemini-embedding-2");
    expect(result.gameDeck.questions[0]?.sourceSlideIndex).toBe(115);
    expect(progressMessages.some((m) => m.includes("banco vetorial"))).toBe(true);

    expect(capturedPrompts).toHaveLength(1);
    const promptSent = capturedPrompts[0]!;
    expect(promptSent.length).toBeLessThanOrEqual(26_000);
    expect(promptSent).toContain("Primeira República");
    expect(promptSent).toContain("Era Vargas");
    expect(promptSent).toContain("Constituição Cidadã de 1988");

    const savedSummary = await loadDeckFactBankSummary(result.gameDeck.deckId);
    expect(savedSummary?.totalFacts).toBe(result.factBankStats?.totalFacts);
  });

  it("CT02 & CA02: segments continuous 12k plain text and accepts >100-slide PPTX files", async () => {
    const continuousText = Array.from(
      { length: 90 },
      (_, idx) =>
        `Parágrafo contínuo ${idx + 1} sobre geografia física, placas tectônicas e formação do relevo terrestre.`,
    ).join(" ");

    const textPayload = buildPayloadFromPlainText(continuousText, "Geografia");
    expect(textPayload.slides.length).toBeGreaterThan(3);
    expect(textPayload.slides.every((s) => (s.bodyText?.length ?? 0) <= 2_500)).toBe(
      true,
    );

    const pptxFile = await buildSyntheticPptxFile(120);
    const pptxBuffer = new Uint8Array(await pptxFile.arrayBuffer());

    const serverParsed = await parseDocumentWithOptionalQuestions({
      buffer: pptxBuffer,
      filename: pptxFile.name,
    });
    expect(serverParsed.payload.slides).toHaveLength(120);

    const clientResult = await ingestDocumentFileClient(pptxFile, {
      targetCount: 4,
    });
    expect(clientResult.factBankStats?.totalSlides).toBe(120);
    expect(clientResult.factBankStats?.totalFacts).toBeGreaterThanOrEqual(120);
  });

  it("CT04 & CA04: falls back to local lexical vectors when Gemini batchEmbedContents returns 429", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes(":batchEmbedContents")) {
        return new Response(JSON.stringify({ error: { message: "429 Quota" } }), {
          status: 429,
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "História Geral Completa",
                      questions: [
                        {
                          sourceSlideIndex: 60,
                          prompt: "O que marcou a Era Vargas?",
                          options: [
                            "Criação da CLT e industrialização",
                            "Proclamação da República",
                            "Plano Real",
                            "Ciclo do Ouro",
                          ],
                          correctIndex: 0,
                          explanation: "Consolidação das leis trabalhistas.",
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
      );
    });

    const result = await ingestCanonicalPayloadClient(createLargePayload(80), {
      targetCount: 4,
      aiKey: { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
    });

    expect(result.aiWarning).toBeUndefined();
    expect(result.factBankStats?.embeddingModel).toBe("local-lexical-hash-v1");
    expect(result.gameDeck.questions[0]?.prompt).toContain("Era Vargas");
  });

  it("CT05 & CA05: grounds single-question regeneration and reinforcement quiz in stored fact bank", async () => {
    const promptsReceived: string[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        contents?: Array<{ parts?: Array<{ text?: string }> }>;
      };
      const prompt = body.contents?.[0]?.parts?.[0]?.text ?? "";
      promptsReceived.push(prompt);

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Reforço",
                      questions: [
                        {
                          prompt: "Qual medida trabalhista foi criada na Era Vargas?",
                          options: ["CLT", "AI-5", "Plano Cruzado", "Lei Áurea"],
                          correctIndex: 0,
                          explanation: "A CLT unificou direitos trabalhistas.",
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
      );
    });

    const ingestRes = await ingestCanonicalPayloadClient(createLargePayload(30), {
      targetCount: 4,
    });
    const deckId = ingestRes.gameDeck.deckId;
    const saved = await browserFactPersistence.loadFactBank(deckId);
    expect(saved).not.toBeNull();

    await regenerateSingleQuestionWithKeyClient(
      ingestRes.gameDeck.questions[0]!,
      ingestRes.gameDeck.title,
      { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
      { deckId },
    );

    await generateReinforcementQuestionsWithKeyClient(
      [
        {
          questionId: "q1",
          prompt: "Explique a Era Vargas e a CLT na industrialização",
          correctOptionId: "A",
          explanation: "Direitos trabalhistas e indústria de base",
          totalAnswers: 10,
          correctAnswers: 2,
          accuracyPercent: 20,
        },
      ],
      ingestRes.gameDeck.title,
      { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
      { deckId },
    );

    expect(promptsReceived).toHaveLength(2);
    expect(promptsReceived[0]).toContain("Fatos de referência do material original");
    expect(promptsReceived[1]).toContain("Fatos relevantes recuperados do arquivo original");
    expect(promptsReceived[1]).toContain("Era Vargas");
  });

  it("recovers automatically from HTTP 503 high-demand error using fallback Gemini model and fails fast on 401", async () => {
    const calledUrls: string[] = [];
    const progressMsgs: string[] = [];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      calledUrls.push(url);

      if (url.includes("gemini-3.5-flash-lite:generateContent")) {
        return new Response(
          JSON.stringify({
            error: {
              message:
                "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
            },
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Ciclo da Água",
                      questions: [
                        {
                          prompt: "O que acontece na condensação?",
                          options: [
                            "Vapor vira líquido",
                            "Gelo vira vapor",
                            "Água evapora",
                            "Solo absorve água",
                          ],
                          correctIndex: 0,
                          explanation: "O resfriamento forma gotículas nas nuvens.",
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
      );
    });

    const sampleLesson =
      "Ciclo da Água\nA condensação ocorre quando o vapor d'água resfria na atmosfera formando nuvens.";

    const recovered = await ingestPlainTextClient(sampleLesson, {
      targetCount: 4,
      aiKey: { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
      onProgress: (m) => progressMsgs.push(m),
    });

    expect(recovered.aiWarning).toBeUndefined();
    expect(recovered.gameDeck.metadata.extractionMode).toBe("ai_generated");
    expect(calledUrls.length).toBe(2);
    expect(calledUrls[0]).toContain("gemini-3.5-flash-lite:generateContent");
    expect(calledUrls[1]).toContain("gemini-3.1-flash-lite:generateContent");
    expect(progressMsgs.some((m) => m.includes("503"))).toBe(true);

    // Non-transient 401 should fail fast on 1 call without trying fallbacks
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "API key not valid" } }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    const authFail = await ingestPlainTextClient(sampleLesson, {
      targetCount: 4,
      aiKey: { apiKey: "AIzaSyInvalidKey", model: "gemini-3.5-flash-lite" },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(authFail.aiWarning).toContain("A chave de IA não foi aceita");

    // Exhausted 503 across all fallback models uses local fallback with capacity guidance
    fetchSpy.mockReset();
    fetchSpy.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            error: { message: "This model is currently experiencing high demand." },
          }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
    );

    const exhausted = await ingestPlainTextClient(sampleLesson, {
      targetCount: 4,
      aiKey: { apiKey: "AIzaSyTest123456", model: "gemini-3.5-flash-lite" },
    });
    expect(exhausted.gameDeck.questions.length).toBeGreaterThan(0);
    expect(exhausted.aiWarning).toContain("A IA está ocupada agora");
    expect(exhausted.aiWarning).not.toContain("painel Admin");
  });
});

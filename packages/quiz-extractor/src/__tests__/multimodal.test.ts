import { describe, expect, it, vi } from "vitest";
import {
  GeminiMultimodalSlideExtractor,
  QuizExtractionError,
  type InteractionsClientLike,
} from "../index.js";

describe("Multimodal Slide & PDF Extractor", () => {
  it("CT01: extracts slides and calibrated questions from screenshot images in 1 pass", async () => {
    const createSpy = vi.fn<InteractionsClientLike["interactions"]["create"]>(
      async () => ({
        output_text: JSON.stringify({
          hasReadableContent: true,
          lessonTitle: "Biomas Brasileiros — Canva",
          subject: "Geografia",
          grade: "7º Ano EF",
          bnccCodes: ["EF07GE11"],
          slides: [
            {
              index: 1,
              kind: "cover",
              title: "Biomas do Brasil",
              bodyText: "Amazônia, Cerrado, Caatinga, Mata Atlântica, Pampa e Pantanal.",
            },
            {
              index: 2,
              kind: "content",
              title: "Cerrado",
              bodyText: "Considerado a savana mais biodiversa do planeta.",
            },
          ],
          questions: [
            {
              sourceSlideIndex: 2,
              type: "multiple_choice",
              prompt: "Qual bioma brasileiro é conhecido como a savana mais biodiversa?",
              options: [
                { id: "A", text: "Pampa" },
                { id: "B", text: "Cerrado" },
                { id: "C", text: "Caatinga" },
                { id: "D", text: "Pantanal" },
              ],
              correctOptionId: "B",
              explanation: "O Cerrado abriga grande biodiversidade e nascentes importantes.",
            },
          ],
        }),
      }),
    );

    const extractor = new GeminiMultimodalSlideExtractor({
      apiKey: "fake-key",
      timeoutMs: 15_000,
      clientFactory: () => ({ interactions: { create: createSpy } }),
    });

    const result = await extractor.extract({
      kind: "images",
      title: "Design sem título - Canva",
      images: [
        { dataBase64: "AAAA", mimeType: "image/jpeg" },
        { dataBase64: "BBBB", mimeType: "image/png" },
      ],
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    const [params] = createSpy.mock.calls[0]!;
    expect(Array.isArray(params.input)).toBe(true);
    expect(params.input).toEqual([
      expect.objectContaining({ type: "text" }),
      { type: "image", data: "AAAA", mime_type: "image/jpeg" },
      { type: "image", data: "BBBB", mime_type: "image/png" },
    ]);

    expect(result.payload.lesson.title).toBe("Biomas Brasileiros — Canva");
    expect(result.payload.slides).toHaveLength(2);
    expect(result.preGeneratedQuestions).toHaveLength(1);
    expect(result.preGeneratedQuestions[0]?.correctOptionId).toBe("B");
  });

  it("reads PDF base64 via document part and throws 422 when blank/unreadable", async () => {
    const createSpy = vi.fn<InteractionsClientLike["interactions"]["create"]>(
      async () => ({
        output_text: JSON.stringify({
          hasReadableContent: false,
          slides: [],
          questions: [],
        }),
      }),
    );

    const extractor = new GeminiMultimodalSlideExtractor({
      apiKey: "fake-key",
      clientFactory: () => ({ interactions: { create: createSpy } }),
    });

    await expect(
      extractor.extract({
        kind: "pdf",
        title: "Em branco",
        pdfBase64: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
      }),
    ).rejects.toMatchObject({
      httpStatus: 422,
      code: "NO_EXTRACTABLE_CONTENT",
    } satisfies Partial<QuizExtractionError>);

    const [params] = createSpy.mock.calls[0]!;
    expect(params.input).toEqual([
      expect.objectContaining({ type: "text" }),
      {
        type: "document",
        data: Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
        mime_type: "application/pdf",
      },
    ]);
  });

  it("CT05: retains valid questions individually when one generated question violates a rule and logs redacted API errors", async () => {
    const createSpy = vi.fn<InteractionsClientLike["interactions"]["create"]>(
      async () => ({
        output_text: JSON.stringify({
          hasReadableContent: true,
          lessonTitle: "Sistema Solar",
          slides: [
            {
              index: 1,
              kind: "content",
              title: "Planetas Rochosos",
              bodyText: "Mercúrio, Vênus, Terra e Marte são planetas rochosos.",
            },
          ],
          questions: [
            {
              sourceSlideIndex: 1,
              type: "multiple_choice",
              prompt: "Qual planeta é mais próximo do Sol?",
              options: [
                { id: "A", text: "Mercúrio" },
                { id: "B", text: "Terra" },
                { id: "C", text: "Marte" },
                { id: "D", text: "Saturno" },
              ],
              correctOptionId: "A",
              explanation: "Mercúrio tem a órbita mais próxima do Sol.",
            },
            {
              sourceSlideIndex: 1,
              type: "multiple_choice",
              prompt: "Qual afirmação está correta sobre os planetas rochosos?",
              options: [
                { id: "A", text: "São feitos de rocha" },
                { id: "B", text: "Ficam na região interna" },
                { id: "C", text: "Têm superfície sólida" },
                { id: "D", text: "Todas as anteriores" },
              ],
              correctOptionId: "D",
              explanation: "Deve ser descartada por conter opção proibida.",
            },
            {
              sourceSlideIndex: 1,
              type: "multiple_choice",
              prompt: "Qual planeta é conhecido como Planeta Vermelho?",
              options: [
                { id: "A", text: "Vênus" },
                { id: "B", text: "Marte" },
                { id: "C", text: "Júpiter" },
                { id: "D", text: "Urano" },
              ],
              correctOptionId: "B",
              explanation: "O óxido de ferro dá cor avermelhada a Marte.",
            },
            {
              sourceSlideIndex: 1,
              type: "true_false",
              prompt: "A Terra é um planeta rochoso do Sistema Solar.",
              options: [
                { id: "A", text: "Verdadeiro" },
                { id: "B", text: "Falso" },
              ],
              correctOptionId: "A",
              explanation: "A Terra compõe o grupo dos quatro planetas telúricos.",
            },
          ],
        }),
      }),
    );

    const extractor = new GeminiMultimodalSlideExtractor({
      apiKey: "AIzaSyFakeSecretKey1234567890",
      clientFactory: () => ({ interactions: { create: createSpy } }),
    });

    const result = await extractor.extract({
      kind: "images",
      title: "Sistema Solar",
      images: [{ dataBase64: "AAAA", mimeType: "image/jpeg" }],
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(result.preGeneratedQuestions).toHaveLength(3);
    expect(
      result.preGeneratedQuestions.some((q) =>
        q.options.some((o) => /todas as anteriores/i.test(o.text)),
      ),
    ).toBe(false);

    // Verify 429 quota error classification & secret redaction in console.warn
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const quotaExtractor = new GeminiMultimodalSlideExtractor({
      apiKey: "AIzaSySecretKeyNeverLeak99999",
      clientFactory: () => ({
        interactions: {
          create: async () => {
            throw new Error(
              "429 RESOURCE_EXHAUSTED for key AIzaSySecretKeyNeverLeak99999",
            );
          },
        },
      }),
    });

    await expect(
      quotaExtractor.extract({
        kind: "images",
        title: "Teste Cota",
        images: [{ dataBase64: "AAAA", mimeType: "image/jpeg" }],
      }),
    ).rejects.toMatchObject({
      httpStatus: 503,
      code: "AI_EXTRACTION_UNAVAILABLE",
      message: expect.stringMatching(/limite temporário/i),
    });

    const logged = warnSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("[REDACTED]");
    expect(logged).not.toContain("AIzaSySecretKeyNeverLeak99999");
    warnSpy.mockRestore();
  });
});

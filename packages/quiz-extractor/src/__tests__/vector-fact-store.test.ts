import { describe, expect, it, vi } from "vitest";
import type { CanonicalLessonPayload } from "@lousa-viva/contracts";
import {
  DEFAULT_RETRIEVAL_CHAR_BUDGET,
  GeminiRestEmbeddingProvider,
  GeminiSdkEmbeddingProvider,
  InMemoryFactPersistence,
  LOCAL_EMBEDDING_MODEL,
  QuizExtractor,
  VectorFactStore,
  chunkTextIntoFacts,
  cosineSimilarity,
  extractFactsFromPayload,
  type AiGenerationRequest,
} from "../index.js";

function buildLargeLessonPayload(slideCount = 120): CanonicalLessonPayload {
  const slides = Array.from({ length: slideCount }, (_, idx) => {
    const num = idx + 1;
    const region =
      num <= 40
        ? "Introdução à Citologia e Membrana Plasmática"
        : num <= 80
          ? "Metabolismo Energético: Fotossíntese e Respiração Celular"
          : "Genética Mendeliana e Síntese Proteica no Ribossomo";

    return {
      index: num,
      kind: (num === 1 ? "cover" : "content") as "cover" | "content",
      title: `Seção ${num}: ${region}`,
      bodyText: [
        `No slide ${num}, estudamos ${region} com foco nos mecanismos bioquímicos essenciais.`,
        `Fato específico ${num}: o processo ${num} envolve transporte seletivo, enzimas catalisadoras e regulação osmótica na célula eucariótica.`,
        `Exemplo prático ${num}: a organela associada à etapa ${num} mantém o equilíbrio homeostático durante variações térmicas.`,
      ].join(" "),
    };
  });

  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: "lsn_large_bio_120",
      title: "Biologia Celular Completa",
      subject: "Biologia",
      grade: "1ª Série EM",
      bnccCodes: ["EM13CNT202"],
      language: "pt-BR",
    },
    slides,
  };
}

describe("VectorFactStore (Banco Vetorial de Fatos)", () => {
  it("CT01 & CA01: extracts facts from 120+ slides (>40k chars) and retrieves balanced context covering start, middle, and end", async () => {
    const largePayload = buildLargeLessonPayload(120);
    const store = new VectorFactStore({
      persistence: new InMemoryFactPersistence(),
    });

    const { snapshot, fromCache, usedFallbackEmbeddings } =
      await store.indexLessonPayload(largePayload);

    expect(fromCache).toBe(false);
    expect(usedFallbackEmbeddings).toBe(true);
    expect(snapshot.embeddingModel).toBe(LOCAL_EMBEDDING_MODEL);
    expect(snapshot.totalSlides).toBe(120);
    expect(snapshot.totalFacts).toBeGreaterThanOrEqual(120);

    const balanced = await store.retrieveBalancedFacts(snapshot, {
      maxContextChars: DEFAULT_RETRIEVAL_CHAR_BUDGET,
      maxFacts: 36,
      maxPerSlide: 1,
    });

    expect(balanced.formattedContext.length).toBeLessThanOrEqual(
      DEFAULT_RETRIEVAL_CHAR_BUDGET,
    );
    expect(balanced.facts.length).toBeGreaterThanOrEqual(18);

    const slideIndices = balanced.facts.map((f) => f.slideIndex);
    expect(Math.min(...slideIndices)).toBeLessThanOrEqual(20);
    expect(slideIndices.some((n) => n >= 41 && n <= 80)).toBe(true);
    expect(Math.max(...slideIndices)).toBeGreaterThanOrEqual(100);
  });

  it("CT01 (QuizExtractor): passes retrievedFactsContext to AI generator on large files", async () => {
    const largePayload = buildLargeLessonPayload(90);
    let capturedRequest: AiGenerationRequest | undefined;

    const extractor = new QuizExtractor({
      aiGenerator: {
        generate: async (req) => {
          capturedRequest = req;
          return {
            questions: Array.from({ length: req.targetCount }, (_, i) => ({
              sourceSlideIndex: i * 10 + 2,
              type: "multiple_choice",
              prompt: `Pergunta ${i + 1} baseada nos fatos recuperados?`,
              options: [
                { id: "A", text: "Afirmação correta" },
                { id: "B", text: "Distrator 1" },
                { id: "C", text: "Distrator 2" },
                { id: "D", text: "Distrator 3" },
              ],
              correctOptionId: "A",
              explanation: "Baseado no banco vetorial.",
            })),
          };
        },
      },
    });

    const deck = await extractor.extract(largePayload, { targetCount: 6 });
    expect(deck.questions).toHaveLength(6);
    expect(capturedRequest?.retrievedFactsContext).toBeTruthy();
    expect(capturedRequest!.retrievedFactsContext!.length).toBeLessThanOrEqual(
      DEFAULT_RETRIEVAL_CHAR_BUDGET,
    );
    expect(capturedRequest!.retrievedFactsContext).toContain("[Fato #1 |");
  });

  it("CT02: chunkTextIntoFacts segments continuous unbroken text into bounded chunks", () => {
    const continuous = Array.from(
      { length: 40 },
      (_, idx) =>
        `Sentença pedagógica número ${idx + 1} explicando o funcionamento do ciclo biogeoquímico do carbono na biosfera.`,
    ).join(" ");

    const chunks = chunkTextIntoFacts(continuous, 450);
    expect(chunks.length).toBeGreaterThan(5);
    expect(chunks.every((c) => c.length <= 450)).toBe(true);
  });

  it("CT03 & CA03: queryFacts ranks relevant facts highest and enforces per-slide diversity", async () => {
    const payload: CanonicalLessonPayload = {
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: { id: "lsn_q", title: "Ecologia e Energia", language: "pt-BR" },
      slides: [
        {
          index: 1,
          kind: "content",
          title: "Cadeia Alimentar",
          bodyText:
            "Os produtores autotróficos convertem energia solar em biomassa orgânica por fotossíntese.\nConsumidores primários são herbívoros que se alimentam diretamente dos produtores.",
        },
        {
          index: 2,
          kind: "content",
          title: "Termodinâmica",
          bodyText:
            "A segunda lei da termodinâmica determina o aumento da entropia em sistemas isolados.",
        },
        {
          index: 3,
          kind: "content",
          title: "Ciclo do Nitrogênio",
          bodyText:
            "Bactérias fixadoras de nitrogênio convertem N2 atmosférico em amônia assimilável pelas raízes das leguminosas.",
        },
      ],
    };

    const store = new VectorFactStore();
    const { snapshot } = await store.indexLessonPayload(payload);

    const hits = await store.queryFacts(
      snapshot,
      "bactérias fixação nitrogênio amônia leguminosas",
      { topK: 3, maxPerSlide: 1 },
    );

    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]!.fact.slideIndex).toBe(3);
    expect(hits[0]!.fact.text).toContain("Bactérias fixadoras");
    expect(cosineSimilarity(hits[0]!.fact.embedding, hits[0]!.fact.embedding)).toBeCloseTo(1, 3);
  });

  it("CT04 & CA04: GeminiRestEmbeddingProvider uses batchEmbedContents and VectorFactStore falls back locally on HTTP 429", async () => {
    const payload = buildLargeLessonPayload(10);

    const okFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
        requests?: unknown[];
      };
      if (url.includes(":batchEmbedContents")) {
        const count = parsedBody.requests?.length ?? 0;
        return new Response(
          JSON.stringify({
            embeddings: Array.from({ length: count }, (_, idx) => ({
              values: [1, (idx + 1) * 0.1, 0.2, 0.3],
            })),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ embedding: { values: [1, 0.5, 0.2, 0.3] } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const restStore = new VectorFactStore({
      embedder: new GeminiRestEmbeddingProvider({
        apiKey: "test-key",
        fetchFn: okFetch,
      }),
    });

    const okResult = await restStore.indexLessonPayload(payload);
    expect(okResult.usedFallbackEmbeddings).toBe(false);
    expect(okResult.snapshot.embeddingModel).toBe("gemini-embedding-2");

    const hits = await restStore.queryFacts(okResult.snapshot, "fotossíntese", {
      topK: 3,
    });
    expect(hits.length).toBeGreaterThan(0);

    // Simulate HTTP 429 rate limit -> automatic local fallback
    const failingFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: "Rate limit" } }), {
        status: 429,
      });
    }) as unknown as typeof fetch;

    const fallbackStore = new VectorFactStore({
      embedder: new GeminiRestEmbeddingProvider({
        apiKey: "test-key",
        fetchFn: failingFetch,
      }),
    });

    const fallbackResult = await fallbackStore.indexLessonPayload(payload);
    expect(fallbackResult.usedFallbackEmbeddings).toBe(true);
    expect(fallbackResult.snapshot.embeddingModel).toBe(LOCAL_EMBEDDING_MODEL);
    expect(fallbackResult.snapshot.totalFacts).toBeGreaterThan(0);
  });

  it("supports GeminiSdkEmbeddingProvider for Node/server mode", async () => {
    const embedSpy = vi.fn(async ({ contents }: { contents: string[] }) => ({
      embeddings: contents.map(() => ({ values: [0.6, 0.8, 0.0] })),
    }));

    const provider = new GeminiSdkEmbeddingProvider({
      apiKey: "sdk-key",
      clientFactory: () => ({
        models: { embedContent: embedSpy },
      }),
    });

    const docVecs = await provider.embedDocuments([
      { title: "História", text: "Revolução Industrial na Inglaterra." },
    ]);
    const qVec = await provider.embedQuery("Onde começou a Revolução Industrial?");

    expect(docVecs).toHaveLength(1);
    expect(docVecs[0]!).toHaveLength(3);
    expect(qVec).toHaveLength(3);
    expect(embedSpy).toHaveBeenCalledTimes(2);
  });

  it("CT06 & CA06: ignores trivial labels/empty slides and skips embedding calls", async () => {
    const trivialPayload: CanonicalLessonPayload = {
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: { id: "lsn_empty", title: "Aula", language: "pt-BR" },
      slides: [
        { index: 1, kind: "cover", title: "Slide 1", bodyText: "   " },
        { index: 2, kind: "content", title: "Aula 2", bodyText: "Slide 2" },
        { index: 3, kind: "answer_key", title: "Gabarito", bodyText: "1-A, 2-B" },
      ],
    };

    const drafts = extractFactsFromPayload(trivialPayload);
    expect(drafts).toHaveLength(0);

    const embedDocsSpy = vi.fn();
    const store = new VectorFactStore({
      embedder: {
        modelName: "mock-embed",
        embedDocuments: embedDocsSpy,
        embedQuery: vi.fn(),
      },
    });

    const result = await store.indexLessonPayload(trivialPayload);
    expect(result.snapshot.totalFacts).toBe(0);
    expect(embedDocsSpy).not.toHaveBeenCalled();
  });
});

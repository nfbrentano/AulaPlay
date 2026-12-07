import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import { createVisionIngestHandler } from "@/lib/vision-ingest";
import { parseDocumentWithOptionalQuestions } from "@/lib/document-parser";
import {
  filterSlideImageBatch,
  MAX_LAUNCHER_IMAGES,
  validateSlideImageFile,
} from "@/lib/client-image-ingest";

describe("Vision & Visual PDF Ingestion", () => {
  beforeEach(() => {
    globalThis.__lousaSessionStore = new InMemorySessionStore({
      sweepIntervalMs: 0,
    });
  });

  it("CT02: ingests captured Canva/PowerPoint slide screenshots via POST /api/ingest/vision and rejects invalid payloads", async () => {
    const mockExtract = vi.fn(async () => ({
      payload: {
        schemaVersion: "1.0" as const,
        source: "manual_import" as const,
        lesson: {
          id: "images_test_1",
          title: "Ecologia — Canva",
          language: "pt-BR" as const,
        },
        slides: [
          {
            index: 1,
            kind: "cover" as const,
            title: "Cadeia Alimentar",
            bodyText: "Produtores, consumidores e decompositores.",
          },
        ],
      },
      preGeneratedQuestions: [
        {
          id: "q_vision_1",
          sourceSlideIndex: 1,
          type: "multiple_choice" as const,
          prompt: "Qual grupo produz seu próprio alimento na cadeia alimentar?",
          options: [
            { id: "A" as const, text: "Produtores" },
            { id: "B" as const, text: "Consumidores" },
            { id: "C" as const, text: "Decompositores" },
            { id: "D" as const, text: "Carnívoros" },
          ],
          correctOptionId: "A" as const,
          explanation: "Plantas e algas realizam fotossíntese.",
          timeLimitSeconds: 30 as const,
          points: 1000,
          confidence: "needs_review" as const,
        },
      ],
    }));

    const handler = createVisionIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      multimodalExtractor: {
        hasApiKey: () => true,
        extract: mockExtract,
      },
    });

    const tinyJpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");

    const okRes = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.3.1",
        },
        body: JSON.stringify({
          title: "Canva Aula",
          images: [{ dataUrl: `data:image/jpeg;base64,${tinyJpegBase64}` }],
        }),
      }),
    );

    expect(okRes.status).toBe(201);
    expect(okRes.headers.get("set-cookie")).toContain("lousa_host_secret=");
    const okJson = (await okRes.json()) as {
      sessionId: string;
      gameDeck: { title: string; questions: Array<{ prompt: string }> };
    };
    expect(okJson.sessionId).toMatch(/^sess_/);
    expect(okJson.gameDeck.title).toBe("Ecologia — Canva");
    expect(okJson.gameDeck.questions).toHaveLength(1);
    expect(mockExtract).toHaveBeenCalledTimes(1);

    // Reject empty images array
    const emptyRes = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.3.2",
        },
        body: JSON.stringify({ images: [] }),
      }),
    );
    expect(emptyRes.status).toBe(400);

    // Reject disallowed MIME (e.g. image/svg+xml)
    const svgRes = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.3.3",
        },
        body: JSON.stringify({
          images: [
            {
              dataUrl: `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`,
            },
          ],
        }),
      }),
    );
    expect(svgRes.status).toBe(400);

    // Reject > 15 images
    const tooMany = Array.from({ length: 16 }, () => ({
      dataUrl: `data:image/jpeg;base64,${tinyJpegBase64}`,
    }));
    const overflowRes = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.3.4",
        },
        body: JSON.stringify({ images: tooMany }),
      }),
    );
    expect(overflowRes.status).toBe(400);
  });

  it("CT03: falls back to Gemini multimodal extraction for visual/scanned PDFs when unpdf finds no text layer", async () => {
    // Minimal PDF with /XObject tag indicating visual content (zero text operators)
    const visualStream = "q 100 0 0 100 0 0 cm /Im1 Do Q";
    const visualPdf = [
      "%PDF-1.4",
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
      "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /XObject << >> >> >> endobj",
      `4 0 obj << /Length ${visualStream.length} >> stream\n${visualStream}\nendstream endobj`,
      "trailer << /Root 1 0 R >>",
      "%%EOF",
    ].join("\n");

    const multimodalExtract = vi.fn(async () => ({
      payload: {
        schemaVersion: "1.0" as const,
        source: "manual_import" as const,
        lesson: {
          id: "pdf_visual_1",
          title: "História do Brasil",
          language: "pt-BR" as const,
        },
        slides: [
          {
            index: 1,
            kind: "content" as const,
            title: "Independência",
            bodyText: "Em 1822 ocorreu a Independência do Brasil.",
          },
        ],
      },
      preGeneratedQuestions: [],
    }));

    const parsed = await parseDocumentWithOptionalQuestions({
      buffer: new Uint8Array(Buffer.from(visualPdf, "latin1")),
      filename: "canva-exportado.pdf",
      multimodalPdfExtractor: {
        hasApiKey: () => true,
        extract: multimodalExtract,
      },
    });

    expect(multimodalExtract).toHaveBeenCalledTimes(1);
    expect(parsed.payload.lesson.title).toBe("História do Brasil");
    expect(parsed.payload.slides[0]?.bodyText).toContain("1822");
  });

  it("CT06: rejects fake JPEG magic bytes in /api/ingest/vision and falls back to multimodal when unpdf throws on a visual PDF", async () => {
    const handler = createVisionIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      multimodalExtractor: {
        hasApiKey: () => true,
        extract: vi.fn(),
      },
    });

    const disguisedHtml = Buffer.from("<html><body>not a jpeg</body></html>").toString("base64");
    const fakeJpegRes = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.3.99",
        },
        body: JSON.stringify({
          title: "Falso JPEG",
          images: [{ dataUrl: `data:image/jpeg;base64,${disguisedHtml}` }],
        }),
      }),
    );

    expect(fakeJpegRes.status).toBe(400);
    const fakeJson = (await fakeJpegRes.json()) as { error?: string };
    expect(fakeJson.error).toBe("INVALID_IMAGE");

    // Simulate unpdf throwing on a valid %PDF- with /XObject visual content
    const visualPdfWithBrokenFont = [
      "%PDF-1.4",
      "1 0 obj << /Type /Page /Resources << /XObject << >> >> >> endobj",
      "%%EOF",
    ].join("\n");

    const multimodalExtract = vi.fn(async () => ({
      payload: {
        schemaVersion: "1.0" as const,
        source: "manual_import" as const,
        lesson: {
          id: "pdf_broken_font",
          title: "Geografia — Canva PDF",
          language: "pt-BR" as const,
        },
        slides: [
          {
            index: 1,
            kind: "content" as const,
            title: "Relevo Brasileiro",
            bodyText: "Planaltos, planícies e depressões compõem o relevo do Brasil.",
          },
        ],
      },
      preGeneratedQuestions: [],
    }));

    const parsed = await parseDocumentWithOptionalQuestions({
      buffer: new Uint8Array(Buffer.from(visualPdfWithBrokenFont, "latin1")),
      filename: "canva-fontes-custom.pdf",
      unpdfExtractor: async () => {
        throw new Error("Invalid CMap or custom font stream");
      },
      multimodalPdfExtractor: {
        hasApiKey: () => true,
        extract: multimodalExtract,
      },
    });

    expect(multimodalExtract).toHaveBeenCalledTimes(1);
    expect(parsed.payload.lesson.title).toBe("Geografia — Canva PDF");
  });

  it("CT02 & CA06 (UX): filters launcher slide images rejecting .svg/.exe locally and accepts valid PNG/JPG/WebP up to 15", () => {
    const validPng1 = { name: "slide-1.png", type: "image/png", size: 120_000 };
    const validPng2 = { name: "slide-2.png", type: "image/png", size: 140_000 };
    const invalidSvg = { name: "diagrama.svg", type: "image/svg+xml", size: 2_048 };
    const invalidExe = { name: "instalador.exe", type: "application/x-msdownload", size: 40_000 };

    expect(validateSlideImageFile(validPng1).ok).toBe(true);
    expect(validateSlideImageFile(invalidSvg).ok).toBe(false);
    expect(validateSlideImageFile(invalidExe).ok).toBe(false);

    const filtered = filterSlideImageBatch(
      [validPng1, invalidSvg, validPng2, invalidExe],
      0,
      MAX_LAUNCHER_IMAGES,
    );
    expect(filtered.accepted).toHaveLength(2);
    expect(filtered.rejectedMessages).toHaveLength(2);
    expect(filtered.rejectedMessages[0]).toMatch(/\.svg|suportado/i);
    expect(filtered.rejectedMessages[1]).toMatch(/instalador\.exe|suportado/i);
    expect(filtered.truncatedCount).toBe(0);

    // Enforces 15-image cap when queue already has 14 slides
    const capped = filterSlideImageBatch([validPng1, validPng2], 14, 15);
    expect(capped.accepted).toHaveLength(1);
    expect(capped.truncatedCount).toBe(1);
  });

  it("CT04 (UX): forwards targetCount (clamped 1..10) through POST /api/ingest/vision to the multimodal extractor", async () => {
    const receivedTargetCounts: Array<number | undefined> = [];
    const mockExtract = vi.fn(async (input: { targetCount?: number }) => {
      receivedTargetCounts.push(input.targetCount);
      return {
        payload: {
          schemaVersion: "1.0" as const,
          source: "manual_import" as const,
          lesson: {
            id: "images_tc_1",
            title: "História Geral",
            language: "pt-BR" as const,
          },
          slides: [
            {
              index: 1,
              kind: "content" as const,
              title: "Revolução Industrial",
              bodyText: "Máquinas a vapor transformaram a produção têxtil no século XVIII.",
            },
          ],
        },
        preGeneratedQuestions: [
          {
            id: "q_tc_1",
            sourceSlideIndex: 1,
            type: "multiple_choice" as const,
            prompt: "O que impulsionou a primeira Revolução Industrial?",
            options: [
              { id: "A" as const, text: "Máquinas a vapor" },
              { id: "B" as const, text: "Internet" },
              { id: "C" as const, text: "Energia nuclear" },
              { id: "D" as const, text: "Satélites" },
            ],
            correctOptionId: "A" as const,
            timeLimitSeconds: 30 as const,
            points: 1000,
            confidence: "needs_review" as const,
          },
        ],
      };
    });

    const handler = createVisionIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      multimodalExtractor: {
        hasApiKey: () => true,
        extract: mockExtract,
      },
    });

    const tinyPngBase64 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]).toString("base64");

    // 1. Explicit targetCount = 10
    const res10 = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.4.1",
        },
        body: JSON.stringify({
          title: "Revolução Industrial",
          targetCount: 10,
          images: [{ dataUrl: `data:image/png;base64,${tinyPngBase64}` }],
        }),
      }),
    );
    expect(res10.status).toBe(201);

    // 2. Overflow targetCount = 25 -> clamped to 10
    const res25 = await handler(
      new Request("http://localhost:3000/api/ingest/vision", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.3.4.2",
        },
        body: JSON.stringify({
          title: "Revolução Industrial",
          targetCount: 25,
          images: [{ dataUrl: `data:image/png;base64,${tinyPngBase64}` }],
        }),
      }),
    );
    expect(res25.status).toBe(201);

    expect(receivedTargetCounts).toEqual([10, 10]);
  });
});

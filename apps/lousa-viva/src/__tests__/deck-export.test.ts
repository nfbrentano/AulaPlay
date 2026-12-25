import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { GameDeck, GameQuestion } from "@lousa-viva/contracts/schemas";
import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildDeckPdfBytes,
  buildDeckPptxBytes,
  exportDeckAsPdf,
  exportDeckAsPptx,
} from "@/lib/deck-export";

function makeQuestion(
  index: number,
  overrides: Partial<GameQuestion> = {},
): GameQuestion {
  return {
    id: `q_${index}`,
    type: "multiple_choice",
    prompt: `Pergunta ${index}: Qual é a capital histórica associada ao tema ${index}?`,
    options: [
      { id: "A", text: `Alternativa A da questão ${index}` },
      { id: "B", text: `Alternativa B correta da questão ${index}` },
      { id: "C", text: `Alternativa C da questão ${index}` },
      { id: "D", text: `Alternativa D da questão ${index}` },
    ],
    correctOptionId: "B",
    explanation: `Explicação pedagógica da questão ${index}.`,
    timeLimitSeconds: 30,
    points: 1000,
    confidence: "high",
    ...overrides,
  };
}

function makeDeck(
  questions: GameQuestion[],
  title = "Revisão de Língua Portuguesa & História",
): GameDeck {
  return {
    deckId: "deck_export_test",
    lessonId: "lsn_export_test",
    contentHash: "a".repeat(64),
    title,
    metadata: {
      subject: "Língua Portuguesa",
      grade: "6º Ano EF",
      bnccCodes: questions
        .map((q) => q.bnccCode)
        .filter((c): c is string => Boolean(c)),
      extractionMode: "deterministic",
    },
    questions,
    createdAt: "2026-12-22T12:00:00.000Z",
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Deck Export (PPTX & PDF)", () => {
  it("CT01: generates PPTX with 5 slides, green gabarito highlight, presenter notes, and BNCC footer on matching slides", async () => {
    const questions = [
      makeQuestion(1, { bnccCode: "EF06LP01", correctOptionId: "A" }),
      makeQuestion(2, { bnccCode: "EF06LP02", correctOptionId: "B" }),
      makeQuestion(3, { bnccCode: undefined, correctOptionId: "C" }),
      makeQuestion(4, { bnccCode: "EF06LP04", correctOptionId: "D" }),
      makeQuestion(5, { bnccCode: undefined, explanation: undefined }),
    ];
    const deck = makeDeck(questions);

    const pptxBytes = await buildDeckPptxBytes(deck, deck.title);
    expect(pptxBytes.byteLength).toBeGreaterThan(1000);

    const zip = await JSZip.loadAsync(pptxBytes);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort();
    expect(slideFiles).toHaveLength(5);

    const slide1Xml = await zip.file("ppt/slides/slide1.xml")!.async("text");
    expect(slide1Xml).toContain("Q1");
    expect(slide1Xml).toContain("Pergunta 1");
    expect(slide1Xml).toContain("RESPOSTA CORRETA");
    expect(slide1Xml).toContain("DCFCE7");
    expect(slide1Xml).toContain("BNCC: EF06LP01");

    const slide2Xml = await zip.file("ppt/slides/slide2.xml")!.async("text");
    expect(slide2Xml).toContain("Q2");
    expect(slide2Xml).toContain("BNCC: EF06LP02");

    const slide3Xml = await zip.file("ppt/slides/slide3.xml")!.async("text");
    expect(slide3Xml).toContain("Q3");
    expect(slide3Xml).not.toContain("BNCC:");

    const slide4Xml = await zip.file("ppt/slides/slide4.xml")!.async("text");
    expect(slide4Xml).toContain("Q4");
    expect(slide4Xml).toContain("BNCC: EF06LP04");

    const slide5Xml = await zip.file("ppt/slides/slide5.xml")!.async("text");
    expect(slide5Xml).toContain("Q5");
    expect(slide5Xml).not.toContain("BNCC:");

    const noteFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(name))
      .sort();
    expect(noteFiles.length).toBeGreaterThanOrEqual(4);
    const note1Xml = await zip.file("ppt/notesSlides/notesSlide1.xml")!.async("text");
    expect(note1Xml).toContain("Explicação pedagógica da questão 1");
    if (zip.file("ppt/notesSlides/notesSlide5.xml")) {
      const note5Xml = await zip.file("ppt/notesSlides/notesSlide5.xml")!.async("text");
      expect(note5Xml).not.toContain("Explicação pedagógica");
    }
  });

  it("CT02: generates PDF with 1 question per page, alternatives table, green bold correct row, and BNCC footer", async () => {
    const questions = [
      makeQuestion(1, { bnccCode: "EF06MA01", correctOptionId: "A" }),
      makeQuestion(2, {
        type: "true_false",
        options: [
          { id: "A", text: "Verdadeiro" },
          { id: "B", text: "Falso" },
        ],
        correctOptionId: "B",
        bnccCode: undefined,
      }),
      makeQuestion(3, { bnccCode: "EF06MA03", correctOptionId: "D" }),
    ];
    const deck = makeDeck(questions, "Frações e Decimais");

    const pdfBytes = await buildDeckPdfBytes(deck, deck.title);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe("%PDF-");

    // Verify green fill (220/255 ≈ 0.86, 252/255 ≈ 0.99, 231/255 ≈ 0.91) is emitted in PDF stream
    const rawPdfText = new TextDecoder("latin1").decode(pdfBytes);
    expect(rawPdfText).toMatch(/0\.86\d*\s+0\.99\d*\s+0\.91\d*\s+rg/);

    const pdf = await getDocumentProxy(new Uint8Array(pdfBytes));
    const extracted = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(extracted.text)
      ? extracted.text
      : [String(extracted.text ?? "")];

    expect(pages).toHaveLength(3);
    expect(pages[0]).toContain("Q1");
    expect(pages[0]).toContain("Letra");
    expect(pages[0]).toContain("Texto");
    expect(pages[0]).toContain("[RESPOSTA CORRETA]");
    expect(pages[0]).toContain("BNCC: EF06MA01");

    expect(pages[1]).toContain("Q2");
    expect(pages[1]).toContain("Verdadeiro");
    expect(pages[1]).toContain("Falso");
    expect(pages[1]).toContain("[RESPOSTA CORRETA]");
    expect(pages[1]).not.toContain("BNCC:");

    expect(pages[2]).toContain("Q3");
    expect(pages[2]).toContain("BNCC: EF06MA03");
  });

  it("CT01 & CT04: triggers automatic browser download with slugified filename for PPTX and PDF", async () => {
    const deck = makeDeck([makeQuestion(1, { bnccCode: "EF07HI01" })], "História do Brasil: Império");

    const appendedAnchors: Array<{ href: string; download: string; clicked: boolean }> = [];
    const mockDocument = {
      createElement: vi.fn(() => {
        const anchor = {
          href: "",
          download: "",
          clicked: false,
          click() {
            this.clicked = true;
          },
        };
        appendedAnchors.push(anchor);
        return anchor;
      }),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    };

    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    const originalUrl = globalThis.URL;
    const MockUrl = Object.assign(
      function () {
        return originalUrl;
      },
      originalUrl,
      {
        createObjectURL: vi.fn((blob: Blob) => {
          const fakeUrl = `blob:aulaplay/${createdUrls.length + 1}:${blob.type}`;
          createdUrls.push(fakeUrl);
          return fakeUrl;
        }),
        revokeObjectURL: vi.fn((url: string) => {
          revokedUrls.push(url);
        }),
      },
    );

    vi.stubGlobal("document", mockDocument);
    vi.stubGlobal("URL", MockUrl);

    await exportDeckAsPptx(deck, deck.title);
    await exportDeckAsPdf(deck, deck.title);

    expect(appendedAnchors).toHaveLength(2);
    expect(appendedAnchors[0]?.download).toBe("historia-do-brasil-imperio.pptx");
    expect(appendedAnchors[0]?.clicked).toBe(true);
    expect(appendedAnchors[1]?.download).toBe("historia-do-brasil-imperio.pdf");
    expect(appendedAnchors[1]?.clicked).toBe(true);
    expect(createdUrls[0]).toContain(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    expect(createdUrls[1]).toContain("application/pdf");
    expect(revokedUrls).toEqual(createdUrls);
  });

  it("RNF01: generates 20-question PPTX and PDF well under 10 seconds and rejects empty decks", async () => {
    const twentyQuestions = Array.from({ length: 20 }, (_, i) =>
      makeQuestion(i + 1, { bnccCode: `EF08CI0${(i % 9) + 1}` }),
    );
    const deck = makeDeck(twentyQuestions, "Revisão Completa 20 Questões");

    const t0 = performance.now();
    const [pptxBytes, pdfBytes] = await Promise.all([
      buildDeckPptxBytes(deck, deck.title),
      buildDeckPdfBytes(deck, deck.title),
    ]);
    const elapsedMs = performance.now() - t0;

    expect(pptxBytes.byteLength).toBeGreaterThan(5000);
    expect(pdfBytes.byteLength).toBeGreaterThan(5000);
    expect(elapsedMs).toBeLessThan(10_000);

    const emptyDeck = { ...deck, questions: [] } as unknown as GameDeck;
    await expect(buildDeckPptxBytes(emptyDeck)).rejects.toThrow(/1 pergunta ativa/);
    await expect(buildDeckPdfBytes(emptyDeck)).rejects.toThrow(/1 pergunta ativa/);
  });

  it("CT03 (CA05): keeps pptxgenjs and jspdf lazy-loaded out of LobbyClient and deck-export top-level imports", () => {
    const lobbySource = readFileSync(
      resolve(process.cwd(), "src/components/LobbyClient.tsx"),
      "utf8",
    );
    const ptBrSource = readFileSync(
      resolve(process.cwd(), "src/lib/i18n/pt-br.ts"),
      "utf8",
    );
    const exportSource = readFileSync(
      resolve(process.cwd(), "src/lib/deck-export.ts"),
      "utf8",
    );

    // LobbyClient must use dynamic import for deck-export and never import pptxgenjs/jspdf directly
    expect(lobbySource).not.toMatch(/^import\s+.*pptxgenjs/m);
    expect(lobbySource).not.toMatch(/^import\s+.*jspdf/m);
    expect(lobbySource).not.toMatch(/^import\s+.*deck-export/m);
    expect(lobbySource).toMatch(/import\(\s*["']@\/lib\/deck-export["']\s*\)/);
    expect(lobbySource).toContain("t.lobby.exportPptx");
    expect(lobbySource).toContain("t.lobby.exportPdf");
    expect(ptBrSource).toContain("Exportar PPTX");
    expect(ptBrSource).toContain("Exportar PDF");
    expect(ptBrSource).toContain("Gerando PPTX…");
    expect(ptBrSource).toContain("Gerando PDF…");

    // deck-export must load pptxgenjs, jspdf and jspdf-autotable dynamically
    expect(exportSource).not.toMatch(/^import\s+.*pptxgenjs/m);
    expect(exportSource).not.toMatch(/^import\s+.*jspdf/m);
    expect(exportSource).toContain('import("pptxgenjs")');
    expect(exportSource).toContain('import("jspdf")');
    expect(exportSource).toContain('import("jspdf-autotable")');
  });
});

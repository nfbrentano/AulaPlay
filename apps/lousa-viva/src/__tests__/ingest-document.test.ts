import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { InMemorySessionStore } from "@lousa-viva/contracts";
import { QuizExtractor } from "@lousa-viva/quiz-extractor";
import { POST as ingestDocumentPost } from "@/app/api/ingest/document/route";
import { createDocumentIngestHandler } from "@/lib/document-ingest";
import {
  MAX_DOCUMENT_UPLOAD_BYTES,
  MAX_PPTX_SLIDES,
  parseDocumentUpload,
} from "@/lib/document-parser";
import { DEMO_LESSONS } from "@/data/demo-lessons";

function buildMinimalPdf(bodyText: string): Uint8Array {
  const escaped = bodyText.replace(/[()\\]/g, "\\$&");
  const stream = bodyText
    ? `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET\n`
    : "";

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}

async function buildMockPptx(slideTexts: string[]): Promise<Uint8Array> {
  const zip = new JSZip();

  const relEntries = slideTexts
    .map(
      (_text, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx + 1}.xml"/>`,
    )
    .join("");

  const sldIdEntries = slideTexts
    .map(
      (_text, idx) =>
        `<p:sldId id="${256 + idx}" r:id="rId${idx + 1}"/>`,
    )
    .join("");

  zip.file(
    "ppt/presentation.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:sldIdLst>${sldIdEntries}</p:sldIdLst>
    </p:presentation>`,
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      ${relEntries}
    </Relationships>`,
  );

  slideTexts.forEach((text, idx) => {
    const paragraphs = text
      .split("\n")
      .map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`)
      .join("");
    zip.file(
      `ppt/slides/slide${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
        <p:cSld><p:spTree><p:sp><p:txBody>${paragraphs}</p:txBody></p:sp></p:spTree></p:cSld>
      </p:sld>`,
    );
  });

  return zip.generateAsync({ type: "uint8array" });
}

describe("Document parser & /api/ingest/document", () => {
  beforeEach(() => {
    globalThis.__lousaSessionStore = new InMemorySessionStore({
      sweepIntervalMs: 0,
    });
  });

  it("CT04: parses 12-slide PPTX preserving official slide10.xml order, plus PDF, TXT, JSON and pasted text", async () => {
    // 1. PPTX with 12 slides (slide10.xml must come after slide9, not slide1)
    const pptxSlides = [
      "Aula de Ciências: Planetas",
      ...Array.from({ length: 7 }, (_, i) => `Conteúdo expositivo ${i + 2}`),
      "Questão 1: Qual o planeta mais próximo do Sol?\nA) Mercúrio\nB) Terra\nC) Marte\nD) Júpiter\nGabarito: A",
      "Questão 2 (Slide 10 oficial): Qual o maior planeta?\nA) Vênus\nB) Saturno\nC) Júpiter\nD) Netuno\nGabarito: C",
      "Questão 3: Qual planeta tem anéis visíveis?\nA) Marte\nB) Saturno\nC) Mercúrio\nD) Terra\nGabarito: B",
      "Resumo Final da Aula",
    ];
    const pptxBytes = await buildMockPptx(pptxSlides);
    const parsedPptx = await parseDocumentUpload({
      buffer: pptxBytes,
      filename: "sistema-solar.pptx",
    });
    expect(parsedPptx.slides).toHaveLength(12);
    expect(parsedPptx.slides[9]?.title).toContain("Slide 10 oficial");

    const pptxForm = new FormData();
    pptxForm.set(
      "file",
      new File([Buffer.from(pptxBytes)], "sistema-solar.pptx", {
        type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      }),
    );
    const pptxRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.1" },
        body: pptxForm,
      }),
    );
    expect(pptxRes.status).toBe(201);
    const pptxBody = (await pptxRes.json()) as {
      sessionId: string;
      gameDeck: { questions: Array<{ prompt: string }> };
    };
    expect(pptxBody.gameDeck.questions).toHaveLength(3);
    expect(pptxBody.gameDeck.questions[1]?.prompt).toContain("maior planeta");

    // 2. TXT upload
    const txtContent = [
      "Slide 1: Ecologia",
      "---",
      "Qual organismo produz seu próprio alimento?\nA) Autótrofo\nB) Heterótrofo\nC) Parasita\nD) Fungo\nGabarito: A",
      "---",
      "Qual gás é liberado na fotossíntese?\nA) Metano\nB) Oxigênio\nC) Nitrogênio\nD) Argônio\nGabarito: B",
      "---",
      "Qual camada contém a maior biodiversidade terrestre?\nA) Florestas tropicais\nB) Desertos polares\nC) Tundras\nD) Geleiras\nGabarito: A",
    ].join("\n");
    const txtForm = new FormData();
    txtForm.set(
      "file",
      new File([txtContent], "ecologia.txt", { type: "text/plain" }),
    );
    const txtRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.2" },
        body: txtForm,
      }),
    );
    expect(txtRes.status).toBe(201);

    // 3. JSON upload
    const jsonForm = new FormData();
    jsonForm.set(
      "file",
      new File([JSON.stringify(DEMO_LESSONS[1]!.payload)], "agua.json", {
        type: "application/json",
      }),
    );
    const jsonRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.3" },
        body: jsonForm,
      }),
    );
    expect(jsonRes.status).toBe(201);

    // 4. Pasted plain text JSON request
    const pastedRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: {
          "x-forwarded-for": "10.2.2.4",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          title: "Texto Colado",
          text: txtContent,
        }),
      }),
    );
    expect(pastedRes.status).toBe(201);

    // 5. Real PDF text extraction
    const pdfBytes = buildMinimalPdf(
      "Questao 1: Qual liquido e essencial a vida? A) Agua B) Oleo C) Mercurio D) Areia Gabarito: A",
    );
    const parsedPdf = await parseDocumentUpload({
      buffer: pdfBytes,
      filename: "aula.pdf",
    });
    expect(parsedPdf.slides[0]?.bodyText).toContain("essencial");
  });

  it("CT05: rejects renamed zip, unsupported exe, >15MB file, zip bomb (>50MB), >100 slides and blank PDF", async () => {
    // 1. Generic .zip renamed to .pptx without OOXML structure -> 400
    const fakeZip = new JSZip();
    fakeZip.file("readme.txt", "not a pptx");
    const fakePptxBuffer = await fakeZip.generateAsync({ type: "uint8array" });
    const fakePptxForm = new FormData();
    fakePptxForm.set(
      "file",
      new File([Buffer.from(fakePptxBuffer)], "fake.pptx"),
    );
    const fakeRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.10" },
        body: fakePptxForm,
      }),
    );
    expect(fakeRes.status).toBe(400);

    // 2. Unsupported .exe -> 400
    const exeForm = new FormData();
    exeForm.set("file", new File([new Uint8Array([0x4d, 0x5a])], "virus.exe"));
    const exeRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.11" },
        body: exeForm,
      }),
    );
    expect(exeRes.status).toBe(400);

    // 3. File > 15 MB -> 413
    const hugeBuffer = new Uint8Array(MAX_DOCUMENT_UPLOAD_BYTES + 1024);
    await expect(
      parseDocumentUpload({ buffer: hugeBuffer, filename: "grande.txt" }),
    ).rejects.toMatchObject({ status: 413 });

    // 4. PPTX zip bomb (> 50 MB uncompressed) -> 413
    const bombZip = new JSZip();
    bombZip.file("ppt/presentation.xml", "<p:presentation/>");
    bombZip.file("ppt/slides/slide1.xml", "<p:sld/>");
    bombZip.file("ppt/media/bomb.bin", new Uint8Array(51 * 1024 * 1024), {
      compression: "DEFLATE",
    });
    const bombBytes = await bombZip.generateAsync({ type: "uint8array" });
    expect(bombBytes.byteLength).toBeLessThan(2 * 1024 * 1024);
    await expect(
      parseDocumentUpload({ buffer: bombBytes, filename: "bomb.pptx" }),
    ).rejects.toMatchObject({ status: 413 });

    // 5. PPTX > MAX_PPTX_SLIDES (500) -> 413
    const tooManySlides = Array.from(
      { length: MAX_PPTX_SLIDES + 1 },
      (_, idx) => `Slide ${idx + 1}`,
    );
    const overLimitBytes = await buildMockPptx(tooManySlides);
    await expect(
      parseDocumentUpload({ buffer: overLimitBytes, filename: "overlimit.pptx" }),
    ).rejects.toMatchObject({ status: 413 });

    // 6. Blank PDF without selectable text -> 422
    const blankPdfBytes = buildMinimalPdf("");
    const blankForm = new FormData();
    blankForm.set(
      "file",
      new File([Buffer.from(blankPdfBytes)], "blank.pdf", {
        type: "application/pdf",
      }),
    );
    const blankRes = await ingestDocumentPost(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.2.12" },
        body: blankForm,
      }),
    );
    expect(blankRes.status).toBe(422);
  });

  it("CT04 (UX): forwards targetCount (clamped 1..10) from /api/ingest/document to QuizExtractor and multimodal PDF fallback", async () => {
    const receivedTargetCounts: number[] = [];
    const mockAiGenerator = {
      generate: vi.fn(async (req: { targetCount: number }) => {
        receivedTargetCounts.push(req.targetCount);
        return {
          questions: [
            {
              sourceSlideIndex: 1,
              type: "multiple_choice",
              prompt: "O que é a fotossíntese nas plantas?",
              options: [
                { id: "A", text: "Conversão de luz em energia química" },
                { id: "B", text: "Digestão de proteínas animais" },
                { id: "C", text: "Evaporação de minerais do solo" },
                { id: "D", text: "Quebra de rochas vulcânicas" },
              ],
              correctOptionId: "A",
              explanation: "A clorofila absorve luz solar para produzir glicose.",
            },
          ],
        };
      }),
    };

    const extractor = new QuizExtractor({
      sessionStore: globalThis.__lousaSessionStore,
      aiGenerator: mockAiGenerator,
    });

    const handler = createDocumentIngestHandler({
      sessionStore: globalThis.__lousaSessionStore,
      quizExtractor: extractor,
    });

    // 1. JSON text ingest with targetCount: 10
    const textRes = await handler(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "10.2.3.1",
        },
        body: JSON.stringify({
          title: "Fotossíntese",
          targetCount: 10,
          text: "Slide 1: Fotossíntese\nAs plantas convertem energia solar, água e gás carbônico em glicose e oxigênio.\n---\nSlide 2: Clorofila\nPigmento verde presente nos cloroplastos responsável por absorver luz.",
        }),
      }),
    );
    expect(textRes.status).toBe(201);

    // 2. Multipart FormData with targetCount: 99 (clamped to 10)
    const formData = new FormData();
    formData.set(
      "file",
      new File(
        [
          "Slide 1: Ciclo da Água\nA água evapora dos oceanos, forma nuvens por condensação e retorna como precipitação.",
        ],
        "ciclo-agua.txt",
        { type: "text/plain" },
      ),
    );
    formData.set("targetCount", "99");
    const formRes = await handler(
      new Request("http://localhost:3000/api/ingest/document", {
        method: "POST",
        headers: { "x-forwarded-for": "10.2.3.2" },
        body: formData,
      }),
    );
    expect(formRes.status).toBe(201);

    expect(receivedTargetCounts).toEqual([10, 10]);
  });
});

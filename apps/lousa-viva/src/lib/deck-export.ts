import type { GameDeck, GameQuestion } from "@lousa-viva/contracts/schemas";
import { slugifyFilename } from "./deck-portability";

const PPTX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const PDF_MIME_TYPE = "application/pdf";

function resolveDeckTitle(deck: GameDeck, title?: string): string {
  const candidate = (title ?? "").trim() || deck.title.trim();
  return candidate || "Aula AulaPlay";
}

function assertExportableDeck(deck: GameDeck): void {
  if (!deck.questions || deck.questions.length === 0) {
    throw new Error(
      "O baralho precisa ter ao menos 1 pergunta ativa para exportar.",
    );
  }
}

function parseEmbeddableDataImage(
  imageUrl?: string | null,
): { dataUrl: string; format: "PNG" | "JPEG" | "WEBP" | "SVG" } | null {
  const trimmed = imageUrl?.trim();
  if (!trimmed) return null;
  if (/^data:image\/webp;base64,/i.test(trimmed)) {
    return { dataUrl: trimmed, format: "WEBP" };
  }
  if (/^data:image\/png;base64,/i.test(trimmed)) {
    return { dataUrl: trimmed, format: "PNG" };
  }
  if (/^data:image\/jpe?g;base64,/i.test(trimmed)) {
    return { dataUrl: trimmed, format: "JPEG" };
  }
  if (/^data:image\/svg\+xml;(?:base64,|charset=utf-8,)/i.test(trimmed)) {
    return { dataUrl: trimmed, format: "SVG" };
  }
  return null;
}

function normalizeQuestionForExport(question: GameQuestion): {
  prompt: string;
  options: Array<{ id: GameQuestion["options"][number]["id"]; text: string }>;
  correctOptionId: GameQuestion["correctOptionId"];
  bnccCode: string | null;
  explanation: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
} {
  const options = question.options.map((opt) => ({
    id: opt.id,
    text: opt.text.trim() || `Opção ${opt.id}`,
  }));
  const hasCorrect = options.some((opt) => opt.id === question.correctOptionId);
  return {
    prompt: question.prompt.trim() || "Pergunta sem título",
    options,
    correctOptionId: hasCorrect ? question.correctOptionId : options[0]!.id,
    bnccCode: question.bnccCode?.trim()
      ? question.bnccCode.trim().toUpperCase().slice(0, 32)
      : null,
    explanation: question.explanation?.trim() || null,
    imageUrl: question.imageUrl?.trim() || null,
    imageAlt: question.imageAlt?.trim().slice(0, 240) || null,
  };
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    throw new Error(
      "Download automático disponível apenas no navegador.",
    );
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }
}

function toArrayBufferCopy(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function resolvePromptFontSize(prompt: string): number {
  if (prompt.length > 220) return 13;
  if (prompt.length > 140) return 15;
  return 18;
}

function resolveOptionFontSize(text: string): number {
  if (text.length > 110) return 10.5;
  if (text.length > 70) return 11.5;
  return 13;
}

/**
 * Generates PPTX bytes for a GameDeck (1 question per slide).
 * Loads `pptxgenjs` lazily so it is excluded from initial page bundles.
 */
export async function buildDeckPptxBytes(
  deck: GameDeck,
  title: string = deck.title,
): Promise<Uint8Array> {
  assertExportableDeck(deck);
  const effectiveTitle = resolveDeckTitle(deck, title);

  const pptxModule = await import("pptxgenjs");
  const PptxGenJS = pptxModule.default;
  const pptx = new PptxGenJS();

  pptx.layout = "LAYOUT_16x9";
  pptx.title = effectiveTitle;
  pptx.subject = deck.metadata.subject?.trim() || "AulaPlay";
  pptx.author = "AulaPlay";

  const total = deck.questions.length;
  const metaParts = [
    effectiveTitle,
    deck.metadata.subject?.trim(),
    deck.metadata.grade?.trim(),
  ].filter(Boolean);

  deck.questions.forEach((rawQuestion, index) => {
    const q = normalizeQuestionForExport(rawQuestion);
    const slide = pptx.addSlide();
    slide.background = { color: "F8FAFC" };

    // Top accent strip
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: "4F46E5" },
      line: { color: "4F46E5", width: 0 },
    });

    // Numbered question badge (Q1, Q2...)
    slide.addShape("roundRect", {
      x: 0.5,
      y: 0.25,
      w: 0.9,
      h: 0.42,
      rectRadius: 0.08,
      fill: { color: "4F46E5" },
      line: { color: "4F46E5", width: 0 },
    });
    slide.addText(`Q${index + 1}`, {
      x: 0.5,
      y: 0.25,
      w: 0.9,
      h: 0.42,
      fontSize: 16,
      bold: true,
      color: "FFFFFF",
      align: "center",
      valign: "middle",
      fontFace: "Arial",
    });

    // Lesson title & metadata
    slide.addText(metaParts.join(" · "), {
      x: 1.55,
      y: 0.25,
      w: 7.95,
      h: 0.42,
      fontSize: 11,
      color: "475569",
      align: "right",
      valign: "middle",
      fontFace: "Arial",
    });

    // Prompt container (+ optional question image on the right)
    const embeddableImage = parseEmbeddableDataImage(q.imageUrl);
    const hasSlideImage = Boolean(embeddableImage);
    const promptBoxW = hasSlideImage ? 6.0 : 9.0;

    slide.addShape("roundRect", {
      x: 0.5,
      y: 0.82,
      w: promptBoxW,
      h: 1.38,
      rectRadius: 0.08,
      fill: { color: "FFFFFF" },
      line: { color: "E2E8F0", width: 1 },
    });
    slide.addText(q.prompt, {
      x: 0.7,
      y: 0.9,
      w: promptBoxW - 0.4,
      h: 1.22,
      fontSize: resolvePromptFontSize(q.prompt),
      bold: true,
      color: "0F172A",
      valign: "middle",
      fontFace: "Arial",
    });

    if (embeddableImage) {
      try {
        slide.addImage({
          data: embeddableImage.dataUrl,
          x: 6.68,
          y: 0.82,
          w: 2.82,
          h: 1.38,
          sizing: { type: "contain", w: 2.82, h: 1.38 },
          ...(q.imageAlt ? { altText: q.imageAlt } : {}),
        });
      } catch {
        // Keep slide export resilient if image payload cannot be embedded.
      }
    }

    // Options in 2 columns
    const colX = [0.5, 5.1] as const;
    const rowY = [2.38, 3.7] as const;
    const cardW = 4.4;
    const cardH = q.options.length <= 2 ? 1.85 : 1.16;

    q.options.forEach((opt, optIdx) => {
      const col = optIdx % 2;
      const row = Math.floor(optIdx / 2);
      const x = colX[col]!;
      const y = rowY[row]!;
      const isCorrect = opt.id === q.correctOptionId;
      const optFontSize = resolveOptionFontSize(opt.text);

      slide.addShape("roundRect", {
        x,
        y,
        w: cardW,
        h: cardH,
        rectRadius: 0.08,
        fill: { color: isCorrect ? "DCFCE7" : "FFFFFF" },
        line: {
          color: isCorrect ? "16A34A" : "CBD5E1",
          width: isCorrect ? 1.75 : 1,
        },
      });

      if (isCorrect) {
        slide.addText(
          [
            {
              text: "RESPOSTA CORRETA",
              options: {
                fontSize: 9.5,
                bold: true,
                color: "15803D",
                breakLine: true,
              },
            },
            {
              text: `${opt.id}) ${opt.text}`,
              options: {
                fontSize: optFontSize,
                bold: true,
                color: "14532D",
              },
            },
          ],
          {
            x: x + 0.16,
            y: y + 0.08,
            w: cardW - 0.32,
            h: cardH - 0.16,
            valign: "middle",
            fontFace: "Arial",
          },
        );
      } else {
        slide.addText(`${opt.id}) ${opt.text}`, {
          x: x + 0.16,
          y: y + 0.08,
          w: cardW - 0.32,
          h: cardH - 0.16,
          fontSize: optFontSize,
          bold: false,
          color: "1E293B",
          valign: "middle",
          fontFace: "Arial",
        });
      }
    });

    // Footer: BNCC code (when present) + slide number
    if (q.bnccCode) {
      slide.addText(`BNCC: ${q.bnccCode}`, {
        x: 0.5,
        y: 5.12,
        w: 4.5,
        h: 0.32,
        fontSize: 10,
        bold: true,
        color: "4338CA",
        valign: "middle",
        fontFace: "Arial",
      });
    }

    slide.addText(`Questão ${index + 1} de ${total} · AulaPlay`, {
      x: 5.0,
      y: 5.12,
      w: 4.5,
      h: 0.32,
      fontSize: 10,
      color: "64748B",
      align: "right",
      valign: "middle",
      fontFace: "Arial",
    });

    if (q.explanation) {
      slide.addNotes(`Resposta correta: ${q.correctOptionId}\n${q.explanation}`);
    }
  });

  const output = await pptx.write({ outputType: "uint8array" });
  if (output instanceof Uint8Array) {
    return output;
  }
  if (output instanceof ArrayBuffer) {
    return new Uint8Array(output);
  }
  if (typeof Blob !== "undefined" && output instanceof Blob) {
    return new Uint8Array(await output.arrayBuffer());
  }
  throw new Error("Formato de saída inesperado ao gerar PPTX.");
}

/**
 * Generates PDF bytes for a GameDeck (1 question per page).
 * Loads `jspdf` and `jspdf-autotable` lazily so they are excluded from initial bundles.
 */
export async function buildDeckPdfBytes(
  deck: GameDeck,
  title: string = deck.title,
): Promise<Uint8Array> {
  assertExportableDeck(deck);
  const effectiveTitle = resolveDeckTitle(deck, title);

  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 16;
  const contentW = pageWidth - marginX * 2;
  const total = deck.questions.length;
  const metaLabel = [
    deck.metadata.subject?.trim(),
    deck.metadata.grade?.trim(),
  ]
    .filter(Boolean)
    .join(" · ");

  deck.questions.forEach((rawQuestion, index) => {
    if (index > 0) {
      doc.addPage();
    }

    const q = normalizeQuestionForExport(rawQuestion);

    // Top accent bar
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 0, pageWidth, 4, "F");

    // Question header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(79, 70, 229);
    doc.text(`Q${index + 1} · Questão ${index + 1} de ${total}`, marginX, 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    const shortTitle =
      effectiveTitle.length > 48
        ? `${effectiveTitle.slice(0, 45)}...`
        : effectiveTitle;
    doc.text(shortTitle, pageWidth - marginX, 16, { align: "right" });

    if (metaLabel) {
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(metaLabel, marginX, 22);
    }

    // Divider line
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(marginX, 26, pageWidth - marginX, 26);

    // Prompt
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    const promptY = 36;
    const promptLines = doc.splitTextToSize(q.prompt, contentW) as string[];
    doc.text(promptLines, marginX, promptY);

    const promptBottomY = promptY + promptLines.length * 6.5;
    let nextContentY = promptBottomY + 6;
    const embeddablePdfImage = parseEmbeddableDataImage(q.imageUrl);
    if (embeddablePdfImage && embeddablePdfImage.format !== "SVG") {
      try {
        const imgH = 44;
        const imgW = 76;
        doc.addImage(
          embeddablePdfImage.dataUrl,
          embeddablePdfImage.format,
          marginX,
          nextContentY,
          imgW,
          imgH,
        );
        if (q.imageAlt) {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8.5);
          doc.setTextColor(100, 116, 139);
          const altLines = doc.splitTextToSize(q.imageAlt, contentW) as string[];
          doc.text(altLines.slice(0, 2), marginX, nextContentY + imgH + 4);
          nextContentY += imgH + 4 + Math.min(2, altLines.length) * 3.8 + 3;
        } else {
          nextContentY += imgH + 6;
        }
      } catch {
        // Keep PDF export resilient when image encoding isn't supported by jsPDF.
      }
    }
    const tableStartY = Math.min(nextContentY, 175);

    const correctRowIndex = q.options.findIndex(
      (opt) => opt.id === q.correctOptionId,
    );

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX },
      theme: "grid",
      head: [["Letra", "Texto"]],
      body: q.options.map((opt) => [
        opt.id,
        opt.id === q.correctOptionId
          ? `${opt.text}  [RESPOSTA CORRETA]`
          : opt.text,
      ]),
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 11,
      },
      styles: {
        font: "helvetica",
        fontSize: 11,
        cellPadding: 4.5,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.3,
      },
      columnStyles: {
        0: { cellWidth: 22, halign: "center", fontStyle: "bold" },
        1: { cellWidth: contentW - 22 },
      },
      didParseCell(hookData) {
        if (
          hookData.section === "body" &&
          hookData.row.index === correctRowIndex
        ) {
          hookData.cell.styles.fillColor = [220, 252, 231];
          hookData.cell.styles.textColor = [20, 83, 45];
          hookData.cell.styles.fontStyle = "bold";
        }
      },
    });

    const lastTableY = (
      doc as unknown as { lastAutoTable?: { finalY?: number } }
    ).lastAutoTable?.finalY;

    if (q.explanation && lastTableY && lastTableY < 245) {
      const boxY = lastTableY + 10;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      doc.text("Explicação da resposta:", marginX, boxY);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      const expLines = doc.splitTextToSize(
        q.explanation,
        contentW,
      ) as string[];
      const maxExpLines = Math.max(
        1,
        Math.floor((pageHeight - 28 - (boxY + 6)) / 5),
      );
      doc.text(expLines.slice(0, maxExpLines), marginX, boxY + 6);
    }

    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 20, pageWidth - marginX, pageHeight - 20);

    if (q.bnccCode) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(67, 56, 202);
      doc.text(`BNCC: ${q.bnccCode}`, marginX, pageHeight - 13);
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `AulaPlay · Página ${index + 1} de ${total}`,
      pageWidth - marginX,
      pageHeight - 13,
      { align: "right" },
    );
  });

  const arrayBuffer = doc.output("arraybuffer");
  return new Uint8Array(arrayBuffer);
}

/**
 * Exports the deck as a PPTX file and triggers an automatic browser download.
 */
export async function exportDeckAsPptx(
  deck: GameDeck,
  title: string = deck.title,
): Promise<void> {
  const effectiveTitle = resolveDeckTitle(deck, title);
  const bytes = await buildDeckPptxBytes(deck, effectiveTitle);
  const blob = new Blob([toArrayBufferCopy(bytes)], { type: PPTX_MIME_TYPE });
  triggerBrowserDownload(blob, `${slugifyFilename(effectiveTitle)}.pptx`);
}

/**
 * Exports the deck as a PDF file and triggers an automatic browser download.
 */
export async function exportDeckAsPdf(
  deck: GameDeck,
  title: string = deck.title,
): Promise<void> {
  const effectiveTitle = resolveDeckTitle(deck, title);
  const bytes = await buildDeckPdfBytes(deck, effectiveTitle);
  const blob = new Blob([toArrayBufferCopy(bytes)], { type: PDF_MIME_TYPE });
  triggerBrowserDownload(blob, `${slugifyFilename(effectiveTitle)}.pdf`);
}

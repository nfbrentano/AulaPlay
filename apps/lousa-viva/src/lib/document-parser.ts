import {
  CanonicalLessonPayloadSchema,
  type CanonicalLessonPayload,
  type CanonicalSlide,
  type GameQuestion,
} from "@lousa-viva/contracts";
import type { GeminiMultimodalSlideExtractor } from "@lousa-viva/quiz-extractor";
import { chunkTextIntoFacts } from "@lousa-viva/quiz-extractor";
import { XMLParser } from "fast-xml-parser";
import JSZip from "jszip";
import { HttpStatusError } from "./ingest-service";
import { gradeCalibration, parseGradeLevel } from "./grade-levels";

export const MAX_DOCUMENT_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_PPTX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PPTX_SLIDES = 500;

const SUPPORTED_EXTENSIONS = new Set(["pdf", "pptx", "txt", "json"]);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: false,
  isArray: (name) =>
    name === "p:sldId" || name === "Relationship" || name === "a:p",
});

function getFileExtension(filename: string): string {
  const parts = filename.trim().toLowerCase().split(".");
  return parts.length > 1 ? (parts[parts.length - 1] ?? "") : "";
}

function collectXmlTextNodes(node: unknown, chunks: string[]): void {
  if (node === null || node === undefined) {
    return;
  }
  if (typeof node === "string" || typeof node === "number") {
    const str = String(node).trim();
    if (str) {
      chunks.push(str);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectXmlTextNodes(item, chunks);
    }
    return;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    if ("a:t" in record) {
      collectXmlTextNodes(record["a:t"], chunks);
      return;
    }
    for (const [key, value] of Object.entries(record)) {
      if (key.startsWith("@_")) {
        continue;
      }
      collectXmlTextNodes(value, chunks);
    }
  }
}

function extractParagraphsFromSlideXml(xmlText: string): string[] {
  const parsed = xmlParser.parse(xmlText) as Record<string, unknown>;
  const paragraphs: string[] = [];

  const walkForParagraphs = (node: unknown) => {
    if (node === null || node === undefined) {
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        walkForParagraphs(item);
      }
      return;
    }
    if (typeof node === "object") {
      const record = node as Record<string, unknown>;
      if ("a:p" in record && Array.isArray(record["a:p"])) {
        for (const pNode of record["a:p"]) {
          const runs: string[] = [];
          collectXmlTextNodes(pNode, runs);
          const line = runs.join(" ").replace(/\s+/g, " ").trim();
          if (line) {
            paragraphs.push(line);
          }
        }
        return;
      }
      for (const [key, value] of Object.entries(record)) {
        if (!key.startsWith("@_")) {
          walkForParagraphs(value);
        }
      }
    }
  };

  walkForParagraphs(parsed);
  return paragraphs;
}

function inferSlideKind(text: string, index: number): CanonicalSlide["kind"] {
  if (
    /\b(?:gabarito|respostas?\s+corretas?)\b/i.test(text) &&
    !/\b[A-D]\)/i.test(text)
  ) {
    return "answer_key";
  }
  if (
    /\b(?:quest[ãa]o|pergunta|verdadeiro\s+ou\s+falso)\b/i.test(text) ||
    /(?:^|\n)[A-D][).]\s+/m.test(text)
  ) {
    return "quiz";
  }
  return index === 1 ? "cover" : "content";
}

function normalizePptxTargetPath(rawTarget: string): string {
  const cleaned = rawTarget.replace(/^\/+/, "");
  if (cleaned.startsWith("ppt/")) {
    return cleaned;
  }
  return `ppt/${cleaned.replace(/^\.\.\//, "")}`;
}

async function parsePptxBuffer(
  buffer: Uint8Array,
  title: string,
): Promise<CanonicalLessonPayload> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new HttpStatusError(
      400,
      "INVALID_PPTX",
      "O arquivo .pptx está corrompido ou não é um pacote válido.",
    );
  }

  const presentationFile = zip.file("ppt/presentation.xml");
  const slideEntries = Object.keys(zip.files).filter(
    (name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name) && !zip.files[name]?.dir,
  );

  if (!presentationFile || slideEntries.length === 0) {
    throw new HttpStatusError(
      400,
      "INVALID_PPTX_STRUCTURE",
      "Arquivo inválido: o .pptx enviado não contém a estrutura OOXML esperada (ppt/presentation.xml e ppt/slides/).",
    );
  }

  // Enforce uncompressed size limit (anti-zip bomb) both from metadata and actual decompressed reads
  let totalUncompressed = 0;
  const readEntryWithBudget = async (entry: JSZip.JSZipObject): Promise<string> => {
    const rawMeta = (entry as unknown as { _data?: { uncompressedSize?: number } })
      ._data?.uncompressedSize;
    if (typeof rawMeta === "number" && rawMeta > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new HttpStatusError(
        413,
        "PPTX_UNCOMPRESSED_TOO_LARGE",
        "O arquivo .pptx excede o limite de 50 MB descompactados.",
      );
    }
    const bytes = await entry.async("uint8array");
    totalUncompressed += bytes.byteLength;
    if (totalUncompressed > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new HttpStatusError(
        413,
        "PPTX_UNCOMPRESSED_TOO_LARGE",
        "O arquivo .pptx excede o limite de 50 MB descompactados.",
      );
    }
    return Buffer.from(bytes).toString("utf8");
  };

  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const declaredSize = (entry as unknown as { _data?: { uncompressedSize?: number } })
      ._data?.uncompressedSize;
    if (typeof declaredSize === "number" && declaredSize > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new HttpStatusError(
        413,
        "PPTX_UNCOMPRESSED_TOO_LARGE",
        "O arquivo .pptx excede o limite de 50 MB descompactados.",
      );
    }
  }

  const presentationXml = await readEntryWithBudget(presentationFile);
  const relsFile = zip.file("ppt/_rels/presentation.xml.rels");
  const relMap = new Map<string, string>();

  if (relsFile) {
    const relsXml = await readEntryWithBudget(relsFile);
    const relsParsed = xmlParser.parse(relsXml) as {
      Relationships?: {
        Relationship?: Array<{ "@_Id"?: string; "@_Target"?: string }>;
      };
    };
    for (const rel of relsParsed.Relationships?.Relationship ?? []) {
      if (rel["@_Id"] && rel["@_Target"]) {
        relMap.set(rel["@_Id"], normalizePptxTargetPath(rel["@_Target"]));
      }
    }
  }

  const presParsed = xmlParser.parse(presentationXml) as {
    "p:presentation"?: {
      "p:sldIdLst"?: {
        "p:sldId"?: Array<{ "@_r:id"?: string }>;
      };
    };
  };

  const orderedPaths: string[] = [];
  for (const sldId of presParsed["p:presentation"]?.["p:sldIdLst"]?.["p:sldId"] ?? []) {
    const rId = sldId["@_r:id"];
    if (rId && relMap.has(rId)) {
      orderedPaths.push(relMap.get(rId)!);
    }
  }

  const resolvedSlidePaths =
    orderedPaths.length > 0
      ? orderedPaths
      : slideEntries.sort((a, b) => {
          const numA = Number.parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
          const numB = Number.parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
          return numA - numB;
        });

  if (resolvedSlidePaths.length > MAX_PPTX_SLIDES) {
    throw new HttpStatusError(
      413,
      "PPTX_TOO_MANY_SLIDES",
      `O arquivo .pptx excede o limite máximo de ${MAX_PPTX_SLIDES} slides.`,
    );
  }

  const slides: CanonicalSlide[] = [];
  for (const slidePath of resolvedSlidePaths) {
    const entry = zip.file(slidePath);
    if (!entry) {
      continue;
    }
    const xmlContent = await readEntryWithBudget(entry);
    const lines = extractParagraphsFromSlideXml(xmlContent);
    if (lines.length === 0) {
      continue;
    }
    const index = slides.length + 1;
    const [firstLine, ...restLines] = lines;
    const joined = lines.join("\n");
    slides.push({
      index,
      kind: inferSlideKind(joined, index),
      title: firstLine,
      bodyText: restLines.length > 0 ? restLines.join("\n") : firstLine,
    });
  }

  if (slides.length === 0) {
    throw new HttpStatusError(
      422,
      "EMPTY_DOCUMENT",
      "O arquivo .pptx não possui texto legível nos slides.",
    );
  }

  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: `pptx_${Date.now().toString(36)}`,
      title,
      language: "pt-BR",
    },
    slides,
  };
}

export interface ParsedDocumentResult {
  payload: CanonicalLessonPayload;
  preGeneratedQuestions?: GameQuestion[];
}

function inspectPdfHasVisualContent(buffer: Uint8Array): boolean {
  const sample = Buffer.from(buffer).toString("latin1");
  if (/\/(?:XObject|Image|Form|FlateDecode|DCTDecode)\b/.test(sample)) {
    return true;
  }
  const streamMatch = sample.match(/stream\r?\n([\s\S]*?)endstream/);
  return Boolean(streamMatch?.[1] && streamMatch[1].trim().length > 120);
}

function hasPdfMagicHeader(buffer: Uint8Array): boolean {
  return (
    buffer.byteLength >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  );
}

async function tryMultimodalPdfFallback(
  buffer: Uint8Array,
  title: string,
  multimodalPdfExtractor?: Pick<GeminiMultimodalSlideExtractor, "hasApiKey" | "extract">,
  targetCount?: number,
  grade?: string,
): Promise<ParsedDocumentResult | null> {
  if (
    !multimodalPdfExtractor?.hasApiKey() ||
    !hasPdfMagicHeader(buffer) ||
    !inspectPdfHasVisualContent(buffer)
  ) {
    return null;
  }

  const gradeLevel = parseGradeLevel(grade);
  const aiResult = await multimodalPdfExtractor.extract({
    ...(gradeLevel ? { grade: gradeCalibration(gradeLevel) } : {}),
    kind: "pdf",
    title,
    pdfBase64: Buffer.from(buffer).toString("base64"),
    ...(targetCount !== undefined ? { targetCount } : {}),
  });
  return {
    payload: aiResult.payload,
    ...(aiResult.preGeneratedQuestions.length > 0
      ? { preGeneratedQuestions: aiResult.preGeneratedQuestions }
      : {}),
  };
}

async function parsePdfBufferWithOptions(
  buffer: Uint8Array,
  title: string,
  multimodalPdfExtractor?: Pick<GeminiMultimodalSlideExtractor, "hasApiKey" | "extract">,
  unpdfExtractor?: (buf: Uint8Array) => Promise<string[]>,
  targetCount?: number,
  grade?: string,
): Promise<ParsedDocumentResult> {
  let pages: string[];
  try {
    if (unpdfExtractor) {
      pages = await unpdfExtractor(buffer);
    } else {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: false });
      pages = Array.isArray(extracted.text)
        ? extracted.text
        : [String(extracted.text ?? "")];
    }
  } catch {
    try {
      const fallback = await tryMultimodalPdfFallback(
        buffer,
        title,
        multimodalPdfExtractor,
        targetCount,
        grade,
      );
      if (fallback) {
        return fallback;
      }
    } catch {
      // Fall through to UNREADABLE_PDF
    }
    throw new HttpStatusError(
      422,
      "UNREADABLE_PDF",
      "Não foi possível extrair texto deste PDF. Verifique se o arquivo possui camada de texto selecionável.",
    );
  }

  const slides: CanonicalSlide[] = [];
  for (const rawPage of pages) {
    const cleaned = rawPage.replace(/\r\n?/g, "\n").trim();
    if (!cleaned) {
      continue;
    }
    const index = slides.length + 1;
    const lines = cleaned
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const [firstLine, ...restLines] = lines;
    slides.push({
      index,
      kind: inferSlideKind(cleaned, index),
      ...(firstLine ? { title: firstLine } : {}),
      bodyText: restLines.length > 0 ? restLines.join("\n") : cleaned,
    });
  }

  const totalExtractedChars = slides.reduce(
    (sum, s) => sum + (s.title?.length ?? 0) + (s.bodyText?.length ?? 0),
    0,
  );

  if (totalExtractedChars < 20) {
    try {
      const fallback = await tryMultimodalPdfFallback(
        buffer,
        title,
        multimodalPdfExtractor,
        targetCount,
        grade,
      );
      if (fallback) {
        return fallback;
      }
    } catch (err) {
      if (
        err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: string }).code === "NO_EXTRACTABLE_CONTENT"
      ) {
        throw new HttpStatusError(
          422,
          "EMPTY_PDF",
          "O PDF enviado não contém texto ou slides legíveis.",
        );
      }
    }

    if (slides.length === 0) {
      throw new HttpStatusError(
        422,
        "EMPTY_PDF",
        "O PDF enviado não contém texto selecionável (possivelmente escaneado como imagem). Cole o texto manualmente ou envie outro arquivo.",
      );
    }
  }

  return {
    payload: {
      schemaVersion: "1.0",
      source: "manual_import",
      lesson: {
        id: `pdf_${Date.now().toString(36)}`,
        title,
        language: "pt-BR",
      },
      slides,
    },
  };
}

export function parsePlainTextToPayload(
  rawText: string,
  title: string = "Aula Importada",
): CanonicalLessonPayload {
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    throw new HttpStatusError(
      422,
      "EMPTY_TEXT",
      "O texto enviado está vazio. Cole o conteúdo dos slides antes de importar.",
    );
  }

  let rawChunks: string[];
  if (/^\s*---+\s*$/m.test(normalized)) {
    rawChunks = normalized
      .split(/^\s*---+\s*$/m)
      .map((part) => part.trim())
      .filter(Boolean);
  } else if (/^Slide\s+\d+\b/im.test(normalized)) {
    rawChunks = normalized
      .split(/(?=^Slide\s+\d+\b)/im)
      .map((part) => part.trim())
      .filter(Boolean);
  } else {
    const paragraphs = normalized
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
    rawChunks = paragraphs.length > 1 ? paragraphs : [normalized];
  }

  const chunks: string[] = [];
  for (const part of rawChunks) {
    if (part.length > 2_500) {
      chunks.push(...chunkTextIntoFacts(part, 1_800));
    } else {
      chunks.push(part);
    }
  }

  const slides: CanonicalSlide[] = chunks.map((chunk, idx) => {
    const index = idx + 1;
    const lines = chunk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const [firstLine, ...restLines] = lines;
    return {
      index,
      kind: inferSlideKind(chunk, index),
      ...(firstLine ? { title: firstLine.slice(0, 120) } : {}),
      bodyText: restLines.length > 0 ? restLines.join("\n") : chunk,
    };
  });

  return {
    schemaVersion: "1.0",
    source: "manual_import",
    lesson: {
      id: `txt_${Date.now().toString(36)}`,
      title: title.trim() || "Aula Importada",
      language: "pt-BR",
    },
    slides,
  };
}

export async function parseDocumentWithOptionalQuestions(input: {
  buffer: Uint8Array;
  filename: string;
  titleOverride?: string;
  targetCount?: number;
  grade?: string;
  multimodalPdfExtractor?: Pick<GeminiMultimodalSlideExtractor, "hasApiKey" | "extract">;
  unpdfExtractor?: (buf: Uint8Array) => Promise<string[]>;
}): Promise<ParsedDocumentResult> {
  if (input.buffer.byteLength > MAX_DOCUMENT_UPLOAD_BYTES) {
    throw new HttpStatusError(
      413,
      "FILE_TOO_LARGE",
      "O arquivo enviado excede o limite máximo de 15 MB.",
    );
  }

  const ext = getFileExtension(input.filename);
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new HttpStatusError(
      400,
      "UNSUPPORTED_FILE_TYPE",
      "Formato de arquivo não suportado. Envie .pdf, .pptx, .txt ou .json.",
    );
  }

  const fallbackTitle =
    input.titleOverride?.trim() ||
    input.filename.replace(/\.[^.]+$/, "").trim() ||
    "Aula Importada";

  if (ext === "json") {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(Buffer.from(input.buffer).toString("utf8"));
    } catch {
      throw new HttpStatusError(400, "INVALID_JSON", "Arquivo JSON malformado.");
    }
    const validated = CanonicalLessonPayloadSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new HttpStatusError(
        400,
        "INVALID_PAYLOAD",
        "O arquivo JSON não segue o contrato CanonicalLessonPayload v1.0.",
      );
    }
    return { payload: validated.data };
  }

  if (ext === "txt") {
    const text = Buffer.from(input.buffer).toString("utf8");
    return { payload: parsePlainTextToPayload(text, fallbackTitle) };
  }

  if (ext === "pptx") {
    return { payload: await parsePptxBuffer(input.buffer, fallbackTitle) };
  }

  return parsePdfBufferWithOptions(
    input.buffer,
    fallbackTitle,
    input.multimodalPdfExtractor,
    input.unpdfExtractor,
    input.targetCount,
    input.grade,
  );
}

export async function parseDocumentUpload(input: {
  buffer: Uint8Array;
  filename: string;
  titleOverride?: string;
}): Promise<CanonicalLessonPayload> {
  const result = await parseDocumentWithOptionalQuestions(input);
  return result.payload;
}

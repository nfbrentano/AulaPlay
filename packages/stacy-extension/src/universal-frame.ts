import {
  buildGoogleSlidesExportBase,
  extractFromDocumentContext,
  extractSlidesFromHtmlPresentMarkup,
  type FrameExtractionResult,
} from "./universal-extractor.js";
import type { BookmarkletLessonPayload } from "../../stacy-connector/src/bookmarklet.js";

const MAX_BINARY_BYTES = 15 * 1024 * 1024; // 15 MB
const IN_TAB_FETCH_TIMEOUT_MS = 20_000;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export type GoogleSlidesTabExportResult =
  | {
      ok: true;
      kind: "binary";
      filename: string;
      mimeType: string;
      dataBase64: string;
      title: string;
    }
  | {
      ok: true;
      kind: "payload";
      payload: BookmarkletLessonPayload;
    }
  | {
      ok: false;
      error: string;
    };

async function exportGoogleSlidesFromTab(
  presentationId: string,
  title: string,
  isPublished: boolean,
  accountPrefix = "",
): Promise<GoogleSlidesTabExportResult> {
  const basePath = buildGoogleSlidesExportBase({
    id: presentationId,
    isPublished,
    accountPrefix,
  });

  if (!isPublished) {
    const binaryCandidates = [
      {
        url: `${basePath}/export/pptx`,
        ext: "pptx",
        expectedMime:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        magic: [0x50, 0x4b] as const, // PK (ZIP)
      },
      {
        url: `${basePath}/export/pdf`,
        ext: "pdf",
        expectedMime: "application/pdf",
        magic: [0x25, 0x50, 0x44, 0x46] as const, // %PDF
      },
    ];

    for (const candidate of binaryCandidates) {
      try {
        const res = await fetch(candidate.url, {
          credentials: "include",
          signal: AbortSignal.timeout(IN_TAB_FETCH_TIMEOUT_MS),
        });
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0 || buf.byteLength > MAX_BINARY_BYTES) {
          continue;
        }
        const bytes = new Uint8Array(buf);
        const matchesMagic = candidate.magic.every((b, idx) => bytes[idx] === b);
        if (!matchesMagic) {
          continue;
        }
        return {
          ok: true,
          kind: "binary",
          filename: `google-slides-${presentationId}.${candidate.ext}`,
          mimeType: candidate.expectedMime,
          dataBase64: arrayBufferToBase64(buf),
          title,
        };
      } catch {
        // Try next export strategy
      }
    }

    try {
      const htmlRes = await fetch(`${basePath}/htmlpresent`, {
        credentials: "include",
        signal: AbortSignal.timeout(IN_TAB_FETCH_TIMEOUT_MS),
      });
      if (htmlRes.ok) {
        const html = await htmlRes.text();
        const parsed = extractSlidesFromHtmlPresentMarkup(
          html,
          title,
          window.location.href,
        );
        if (parsed && parsed.slides.length > 0) {
          return { ok: true, kind: "payload", payload: parsed };
        }
      }
    } catch {
      // Fallback handled below
    }
  } else {
    try {
      const pubRes = await fetch(`${basePath}/pub?start=false&loop=false`, {
        credentials: "include",
        signal: AbortSignal.timeout(IN_TAB_FETCH_TIMEOUT_MS),
      });
      if (pubRes.ok) {
        const html = await pubRes.text();
        const parsed = extractSlidesFromHtmlPresentMarkup(
          html,
          title,
          window.location.href,
        );
        if (parsed && parsed.slides.length > 0) {
          return { ok: true, kind: "payload", payload: parsed };
        }
      }
    } catch {
      // Fallback handled below
    }
  }

  return {
    ok: false,
    error:
      "Não foi possível exportar automaticamente este Google Slides (o proprietário pode ter bloqueado download/cópia). Use a Captura Visual abaixo!",
  };
}

async function fetchPdfInSameOrigin(
  pdfUrl: string,
): Promise<{ ok: true; dataBase64: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(pdfUrl, {
      credentials: "include",
      signal: AbortSignal.timeout(IN_TAB_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_BINARY_BYTES) {
      return { ok: false, error: "PDF excede o limite de 15 MB." };
    }
    const bytes = new Uint8Array(buf);
    if (
      bytes[0] !== 0x25 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x44 ||
      bytes[3] !== 0x46
    ) {
      return { ok: false, error: "Conteúdo retornado não é um PDF válido." };
    }
    return { ok: true, dataBase64: arrayBufferToBase64(buf) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Falha ao baixar PDF.",
    };
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __lousaExtractFrame: (() => FrameExtractionResult) | undefined;
  // eslint-disable-next-line no-var
  var __lousaExportGoogleSlides:
    | ((
        presentationId: string,
        title: string,
        isPublished: boolean,
        accountPrefix?: string,
      ) => Promise<GoogleSlidesTabExportResult>)
    | undefined;
  // eslint-disable-next-line no-var
  var __lousaFetchSameOriginPdf:
    | ((
        pdfUrl: string,
      ) => Promise<{ ok: true; dataBase64: string } | { ok: false; error: string }>)
    | undefined;
}

globalThis.__lousaExtractFrame = () => extractFromDocumentContext(window, document);
globalThis.__lousaExportGoogleSlides = exportGoogleSlidesFromTab;
globalThis.__lousaFetchSameOriginPdf = fetchPdfInSameOrigin;

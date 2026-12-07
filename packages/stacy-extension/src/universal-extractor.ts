import {
  buildLessonPayloadFromWindow,
  extractSlidesFromDocument,
  inferSlideKind,
  type BookmarkletLessonPayload,
  type ExtractedSlide,
} from "../../stacy-connector/src/bookmarklet.js";

export type SlidePlatform =
  | "e-stacy"
  | "google_slides"
  | "canva"
  | "powerpoint"
  | "pdf"
  | "web";

export type FrameExtractionResult =
  | {
      kind: "payload";
      platform: SlidePlatform;
      payload: BookmarkletLessonPayload;
    }
  | {
      kind: "pdf_url";
      platform: "pdf";
      pdfUrl: string;
      title: string;
    }
  | {
      kind: "google_slides";
      platform: "google_slides";
      presentationId: string;
      isPublished: boolean;
      accountPrefix: string;
      title: string;
      fallbackPayload?: BookmarkletLessonPayload;
    }
  | {
      kind: "needs_vision";
      platform: SlidePlatform;
      title: string;
      reason: string;
    }
  | {
      kind: "empty";
      platform: SlidePlatform;
      reason: string;
    };

export function isEStacyHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === "e-stacy.com.br" || host.endsWith(".e-stacy.com.br");
}

export interface GoogleSlidesInfo {
  id: string;
  isPublished: boolean;
  accountPrefix: string;
}

export interface GoogleDriveFileInfo {
  id: string;
  accountPrefix: string;
}

export function extractGoogleSlidesInfo(rawUrl: string): GoogleSlidesInfo | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.toLowerCase() !== "docs.google.com") {
      return null;
    }
    const pubMatch = parsed.pathname.match(
      /\/presentation(\/u\/\d+)?\/d\/e\/([a-zA-Z0-9_-]+)/i,
    );
    if (pubMatch?.[2]) {
      return {
        id: pubMatch[2],
        isPublished: true,
        accountPrefix: pubMatch[1] ?? "",
      };
    }
    const stdMatch = parsed.pathname.match(
      /\/presentation(\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)/i,
    );
    if (stdMatch?.[2]) {
      return {
        id: stdMatch[2],
        isPublished: false,
        accountPrefix: stdMatch[1] ?? "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildGoogleSlidesExportBase(info: GoogleSlidesInfo): string {
  const segment = info.isPublished ? `d/e/${info.id}` : `d/${info.id}`;
  return `https://docs.google.com/presentation${info.accountPrefix}/${segment}`;
}

export function extractGoogleDriveInfo(rawUrl: string): GoogleDriveFileInfo | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.toLowerCase() !== "drive.google.com") {
      return null;
    }
    const pathMatch = parsed.pathname.match(
      /^(\/u\/\d+)?\/file\/d\/([a-zA-Z0-9_-]+)/i,
    );
    if (pathMatch?.[2]) {
      return {
        id: pathMatch[2],
        accountPrefix: pathMatch[1] ?? "",
      };
    }
    const acctMatch = parsed.pathname.match(/^(\/u\/\d+)\//i);
    const queryId = parsed.searchParams.get("id")?.trim();
    if (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId)) {
      return {
        id: queryId,
        accountPrefix: acctMatch?.[1] ?? "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function buildGoogleDriveDownloadUrl(info: GoogleDriveFileInfo): string {
  return `https://drive.google.com${info.accountPrefix}/uc?export=download&id=${info.id}`;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  return extractGoogleDriveInfo(rawUrl)?.id ?? null;
}

export function detectSlidePlatform(
  rawUrl: string,
  contentType?: string,
): SlidePlatform {
  if (contentType?.toLowerCase().includes("application/pdf")) {
    return "pdf";
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return "web";
  }

  const host = parsed.hostname.toLowerCase();
  const pathLower = parsed.pathname.toLowerCase();

  if (isEStacyHost(host)) {
    return "e-stacy";
  }
  if (host === "docs.google.com" && /\/presentation\//i.test(pathLower)) {
    return "google_slides";
  }
  if (
    host === "canva.com" ||
    host.endsWith(".canva.com") ||
    host.endsWith(".canva.site")
  ) {
    return "canva";
  }
  if (
    host === "onedrive.live.com" ||
    host.endsWith(".sharepoint.com") ||
    host.endsWith(".officeapps.live.com") ||
    (host.endsWith(".live.com") && /powerpoint|pptx|wac/i.test(rawUrl))
  ) {
    return "powerpoint";
  }
  if (/\.pdf(?:$|[?#])/i.test(`${parsed.pathname}${parsed.search}`)) {
    return "pdf";
  }
  if (extractGoogleDriveFileId(rawUrl)) {
    return "pdf";
  }
  return "web";
}

export function extractPdfUrlFromDocument(
  doc: Document,
  locationHref: string,
): string | null {
  const docContentType = (
    doc as unknown as { contentType?: string }
  ).contentType;
  if (docContentType?.toLowerCase().includes("application/pdf")) {
    return locationHref;
  }
  if (/\.pdf(?:$|[?#])/i.test(locationHref)) {
    return locationHref;
  }
  const driveInfo = extractGoogleDriveInfo(locationHref);
  if (driveInfo) {
    return buildGoogleDriveDownloadUrl(driveInfo);
  }

  if (typeof doc.querySelector === "function") {
    const embed = doc.querySelector(
      "embed[type='application/pdf'], object[type='application/pdf'], iframe[src*='.pdf']",
    ) as
      | (Element & { src?: string; data?: string; getAttribute?: (k: string) => string | null })
      | null;
    const rawTarget =
      embed?.src ||
      embed?.data ||
      embed?.getAttribute?.("src") ||
      embed?.getAttribute?.("data");
    if (rawTarget?.trim()) {
      try {
        const resolved = new URL(rawTarget.trim(), locationHref);
        if (
          resolved.protocol === "https:" ||
          resolved.protocol === "http:" ||
          resolved.protocol === "file:"
        ) {
          return resolved.toString();
        }
      } catch {
        // Ignore invalid embed URL
      }
    }
  }

  return null;
}

function isInsideExcludedChrome(el: Element): boolean {
  let cur: Element | null = el;
  while (cur) {
    const tag = cur.tagName?.toUpperCase() ?? "";
    if (
      tag === "NAV" ||
      tag === "ASIDE" ||
      tag === "FOOTER" ||
      tag === "SCRIPT" ||
      tag === "STYLE" ||
      tag === "NOSCRIPT" ||
      tag === "BUTTON"
    ) {
      return true;
    }
    const role = cur.getAttribute?.("role")?.toLowerCase() ?? "";
    if (
      role === "toolbar" ||
      role === "menubar" ||
      role === "tablist" ||
      role === "navigation"
    ) {
      return true;
    }
    if (cur.getAttribute?.("aria-hidden") === "true") {
      return true;
    }
    const testId = cur.getAttribute?.("data-testid")?.toLowerCase() ?? "";
    if (testId.includes("sidebar") || testId.includes("toolbar")) {
      return true;
    }
    const idAttr = cur.getAttribute?.("id") ?? "";
    if (/ribbon/i.test(idAttr)) {
      return true;
    }
    const cls = typeof cur.className === "string" ? cur.className : "";
    if (/\bms-CommandBar\b/i.test(cls)) {
      return true;
    }
    cur = cur.parentElement ?? null;
  }
  return false;
}

function normalizeCleanTitle(rawTitle: string | undefined, fallback: string): string {
  const cleaned = (rawTitle ?? "")
    .replace(/\s*[-–|·]\s*(?:(?:Google\s+(?:Slides|Apresenta[çc][õo]es)|Apresenta[çc][õo]es\s+Google)|Canva|(?:Microsoft\s+)?PowerPoint(?:\s+Online)?|OneDrive|SharePoint)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function collectCleanTextBlocks(root: Element): Array<{ tag: string; text: string }> {
  if (typeof root.querySelectorAll !== "function") {
    const raw = (root.textContent ?? "").replace(/\s+/g, " ").trim();
    return raw ? [{ tag: "P", text: raw }] : [];
  }

  const blockEls = Array.from(
    root.querySelectorAll(
      "h1, h2, h3, h4, p, li, blockquote, td, th, svg text, [aria-roledescription='slide'], [role='img'][aria-label], .SlideView [aria-label], .WacSlide [aria-label]",
    ),
  );
  const blocks: Array<{ tag: string; text: string }> = [];
  const seen = new Set<string>();

  for (const el of blockEls) {
    if (isInsideExcludedChrome(el)) {
      continue;
    }
    const tag = el.tagName?.toUpperCase() ?? "P";
    const role = el.getAttribute?.("role")?.toLowerCase() ?? "";
    const roleDesc =
      el.getAttribute?.("aria-roledescription")?.toLowerCase() ?? "";
    const isSlideAccessibleLabel =
      role === "img" || roleDesc === "slide";

    // Read aria-label only for accessible slide containers/images, never UI controls
    let text = "";
    if (
      isSlideAccessibleLabel &&
      el.hasAttribute?.("aria-label") &&
      !el.querySelector?.("h1, h2, h3, p, li")
    ) {
      const candidateLabel = (el.getAttribute("aria-label") ?? "")
        .replace(/\s+/g, " ")
        .trim();
      if (candidateLabel.length >= 6) {
        text = candidateLabel;
      }
    } else if (tag !== "DIV" && tag !== "SPAN" && tag !== "A") {
      text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    }

    if (!text || text.length < 2) {
      continue;
    }
    if (el.querySelector?.("h1, h2, h3, h4, p, li") && (tag === "P" || tag === "LI")) {
      continue;
    }

    const dedupeKey = `${tag}:${text.toLowerCase()}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    blocks.push({ tag, text });
  }

  return blocks;
}

function groupBlocksIntoSlides(
  blocks: Array<{ tag: string; text: string }>,
  maxSlides = 30,
): ExtractedSlide[] {
  if (blocks.length === 0) {
    return [];
  }

  const sections: Array<{ title?: string; lines: string[] }> = [];
  let current: { title?: string; lines: string[] } = { lines: [] };

  for (const block of blocks) {
    const isHeading = /^H[1-3]$/.test(block.tag);
    if (isHeading && (current.lines.length > 0 || current.title)) {
      sections.push(current);
      current = { title: block.text, lines: [] };
      continue;
    }
    if (isHeading && !current.title) {
      current.title = block.text;
      continue;
    }
    current.lines.push(block.text);
    if (current.lines.length >= 10) {
      sections.push(current);
      current = { lines: [] };
    }
  }
  if (current.title || current.lines.length > 0) {
    sections.push(current);
  }

  return sections
    .slice(0, maxSlides)
    .map((sec, idx) => {
      const index = idx + 1;
      const bodyText = sec.lines.join("\n").trim();
      const combined = [sec.title ?? "", bodyText].filter(Boolean).join("\n");
      return {
        index,
        kind: inferSlideKind(combined, index),
        ...(sec.title ? { title: sec.title } : {}),
        ...(bodyText ? { bodyText } : {}),
      };
    })
    .filter((s) => Boolean(s.title || s.bodyText));
}

export function extractHtmlPresentationSlides(
  doc: Document,
  platform: SlidePlatform,
  locationHref: string,
): BookmarkletLessonPayload | null {
  const titleFallback = normalizeCleanTitle(doc.title, "Aula da Web");

  // 1. Check dedicated presentation selectors first (Reveal.js, data-slide, .slide)
  if (typeof doc.querySelectorAll === "function") {
    const structuredSelectors = [
      ".reveal .slides > section",
      "section.fr-view.slide",
      "[data-slide]",
      ".stacy-slide",
      ".slide-content",
      "section.slide",
      "article.slide",
      "[aria-roledescription='slide']",
      ".SlideView",
      ".WacSlide",
    ];
    for (const sel of structuredSelectors) {
      const nodes = Array.from(doc.querySelectorAll(sel));
      if (nodes.length >= 1) {
        const slides: ExtractedSlide[] = [];
        for (const node of nodes) {
          if (isInsideExcludedChrome(node)) continue;
          const blocks = collectCleanTextBlocks(node);
          const headingBlock = blocks.find((b) => /^H[1-3]$/.test(b.tag));
          const bodyLines = blocks
            .filter((b) => b !== headingBlock)
            .map((b) => b.text);
          const bodyText = bodyLines.join("\n").trim();
          const titleText = headingBlock?.text;
          if (!titleText && !bodyText) continue;
          const index = slides.length + 1;
          const combined = [titleText ?? "", bodyText].filter(Boolean).join("\n");
          slides.push({
            index,
            kind: inferSlideKind(combined, index),
            ...(titleText ? { title: titleText } : {}),
            ...(bodyText ? { bodyText } : {}),
          });
        }
        if (slides.length > 0) {
          return {
            schemaVersion: "1.0",
            source: "bookmarklet",
            lesson: {
              id: `${platform}_${Date.now().toString(36)}`,
              title: normalizeCleanTitle(slides[0]?.title, titleFallback),
              language: "pt-BR",
            },
            slides,
            ...(locationHref.startsWith("http") ? { returnUrl: locationHref } : {}),
          };
        }
      }
    }
  }

  // 2. Fallback to cleaned main/article/body sections
  const container =
    doc.querySelector?.("main, [role='main'], article") ?? doc.body;
  if (!container) {
    return null;
  }

  const cleanBlocks = collectCleanTextBlocks(container);
  const grouped = groupBlocksIntoSlides(cleanBlocks);
  if (grouped.length === 0) {
    return null;
  }

  const totalChars = grouped.reduce(
    (sum, s) => sum + (s.title?.length ?? 0) + (s.bodyText?.length ?? 0),
    0,
  );
  if (totalChars < 40) {
    return null;
  }

  return {
    schemaVersion: "1.0",
    source: "bookmarklet",
    lesson: {
      id: `${platform}_${Date.now().toString(36)}`,
      title: normalizeCleanTitle(grouped[0]?.title, titleFallback),
      language: "pt-BR",
    },
    slides: grouped,
    ...(locationHref.startsWith("http") ? { returnUrl: locationHref } : {}),
  };
}

export function extractSlidesFromHtmlPresentMarkup(
  htmlText: string,
  title: string,
  locationHref: string,
): BookmarkletLessonPayload | null {
  if (typeof DOMParser !== "undefined") {
    const parsedDoc = new DOMParser().parseFromString(htmlText, "text/html");
    const slideSections = Array.from(
      parsedDoc.querySelectorAll(".slide-content, section, .punch-viewer-content"),
    );
    const slides: ExtractedSlide[] = [];
    for (const section of slideSections) {
      const lines = (section.textContent ?? "")
        .split(/\r?\n/)
        .map((l) => l.replace(/\s+/g, " ").trim())
        .filter(Boolean);
      if (lines.length === 0) continue;
      const index = slides.length + 1;
      const [first, ...rest] = lines;
      const joined = lines.join("\n");
      slides.push({
        index,
        kind: inferSlideKind(joined, index),
        ...(first ? { title: first.slice(0, 140) } : {}),
        bodyText: rest.length > 0 ? rest.join("\n") : joined,
      });
    }
    if (slides.length > 0) {
      return {
        schemaVersion: "1.0",
        source: "bookmarklet",
        lesson: {
          id: `gslides_${Date.now().toString(36)}`,
          title: normalizeCleanTitle(title, "Apresentação Google Slides"),
          language: "pt-BR",
        },
        slides,
        ...(locationHref.startsWith("http") ? { returnUrl: locationHref } : {}),
      };
    }
  }

  // Regex fallback for non-DOM environments / tests
  const stripped = htmlText
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:p|div|li|h[1-6]|section|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (stripped.length === 0) {
    return null;
  }

  return {
    schemaVersion: "1.0",
    source: "bookmarklet",
    lesson: {
      id: `gslides_${Date.now().toString(36)}`,
      title: normalizeCleanTitle(title, "Apresentação Google Slides"),
      language: "pt-BR",
    },
    slides: [
      {
        index: 1,
        kind: inferSlideKind(stripped.join("\n"), 1),
        title: stripped[0]?.slice(0, 120),
        bodyText: stripped.join("\n"),
      },
    ],
  };
}

export function extractFromDocumentContext(
  win: Pick<Window, "location">,
  doc: Document,
): FrameExtractionResult {
  const href = win.location?.href ?? "";
  const hostname = win.location?.hostname ?? "";
  const contentType = (doc as unknown as { contentType?: string }).contentType;
  const platform = detectSlidePlatform(href, contentType);
  const cleanTitle = normalizeCleanTitle(doc.title, "Slides da Aula");

  // 1. E-Stacy deck (uses specialized Froala bookmarklet extractor)
  if (platform === "e-stacy") {
    const payload = buildLessonPayloadFromWindow(win as Window);
    if (payload && payload.slides.length > 0) {
      return { kind: "payload", platform: "e-stacy", payload };
    }
    const direct = extractSlidesFromDocument(doc);
    if (direct.length > 0) {
      return {
        kind: "payload",
        platform: "e-stacy",
        payload: {
          schemaVersion: "1.0",
          source: "bookmarklet",
          lesson: {
            id: `stacy_${Date.now().toString(36)}`,
            title: cleanTitle,
            language: "pt-BR",
          },
          slides: direct,
        },
      };
    }
    return {
      kind: "empty",
      platform: "e-stacy",
      reason: "Nenhum slide visível encontrado nesta página da E-Stacy.",
    };
  }

  // 2. Direct PDF or embedded PDF viewer
  const pdfUrl = extractPdfUrlFromDocument(doc, href);
  if (pdfUrl) {
    return {
      kind: "pdf_url",
      platform: "pdf",
      pdfUrl,
      title: cleanTitle,
    };
  }

  // 3. Google Slides
  if (platform === "google_slides") {
    const info = extractGoogleSlidesInfo(href);
    const domFallback = extractHtmlPresentationSlides(doc, "google_slides", href);
    if (info) {
      return {
        kind: "google_slides",
        platform: "google_slides",
        presentationId: info.id,
        isPublished: info.isPublished,
        accountPrefix: info.accountPrefix,
        title: cleanTitle,
        ...(domFallback ? { fallbackPayload: domFallback } : {}),
      };
    }
  }

  // 4. Canva (DOM layers often virtualized/canvas-based)
  if (platform === "canva") {
    const canvasCount =
      typeof doc.querySelectorAll === "function"
        ? doc.querySelectorAll("canvas").length
        : 0;
    const canvaDom = extractHtmlPresentationSlides(doc, "canva", href);
    const totalChars =
      canvaDom?.slides.reduce(
        (sum, s) => sum + (s.title?.length ?? 0) + (s.bodyText?.length ?? 0),
        0,
      ) ?? 0;

    if (canvaDom && (canvaDom.slides.length >= 2 || (canvasCount === 0 && totalChars >= 120))) {
      return { kind: "payload", platform: "canva", payload: canvaDom };
    }
    return {
      kind: "needs_vision",
      platform: "canva",
      title: cleanTitle,
      reason:
        "No Canva, os slides costumam ser renderizados visualmente (canvas/imagem). Use a Captura Visual abaixo para ler os slides com IA!",
    };
  }

  // 5. PowerPoint Online (may span cross-origin frames or raster images)
  if (platform === "powerpoint") {
    const pptDom = extractHtmlPresentationSlides(doc, "powerpoint", href);
    const totalChars =
      pptDom?.slides.reduce(
        (sum, s) => sum + (s.title?.length ?? 0) + (s.bodyText?.length ?? 0),
        0,
      ) ?? 0;
    if (pptDom && totalChars >= 80) {
      return { kind: "payload", platform: "powerpoint", payload: pptDom };
    }
    return {
      kind: "needs_vision",
      platform: "powerpoint",
      title: cleanTitle,
      reason:
        "Este visualizador do PowerPoint renderizou os slides como imagem ou camada protegida. Use a Captura Visual abaixo!",
    };
  }

  // 6. Generic web page / HTML slides (Reveal.js, Gamma, articles, etc.)
  if (isEStacyHost(hostname)) {
    const payload = buildLessonPayloadFromWindow(win as Window);
    if (payload) {
      return { kind: "payload", platform: "e-stacy", payload };
    }
  }

  const webPayload = extractHtmlPresentationSlides(doc, "web", href);
  if (webPayload && webPayload.slides.length > 0) {
    return { kind: "payload", platform: "web", payload: webPayload };
  }

  return {
    kind: "needs_vision",
    platform: "web",
    title: cleanTitle,
    reason:
      "Não foi encontrado texto suficiente no HTML desta página. Você pode usar a Captura Visual para ler o slide da tela com IA.",
  };
}

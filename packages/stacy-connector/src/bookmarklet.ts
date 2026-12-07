import {
  DEFAULT_LOUSA_ORIGIN,
  launchLousaViva,
  type LaunchHandle,
} from "./connector.js";

export interface ExtractedSlide {
  index: number;
  kind?: "cover" | "content" | "quiz" | "answer_key" | "activity" | "unknown";
  title?: string;
  bodyText?: string;
  bulletPoints?: string[];
  imageUrl?: string;
}

export interface BookmarkletLessonPayload {
  schemaVersion: "1.0";
  source: "bookmarklet";
  lesson: {
    id: string;
    title: string;
    language: "pt-BR";
  };
  slides: ExtractedSlide[];
  returnUrl?: string;
}

export function isAllowedBookmarkletHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) {
    return false;
  }
  return (
    host === "e-stacy.com.br" ||
    host.endsWith(".e-stacy.com.br") ||
    host === "localhost" ||
    host === "127.0.0.1"
  );
}

const SLIDE_SELECTORS = [
  "section.fr-view.slide",
  "[data-slide]",
  "[data-testid='slide']",
  ".stacy-slide",
  "section.slide",
  "article.slide",
  ".slide",
];

const BLOCK_SELECTOR = "h1, h2, h3, h4, p, li, blockquote, tr, div";
const QUESTION_LIKE_PATTERN =
  /\b(?:quest[ãa]o|pergunta|desafio|qual|quais|como|onde|quem|quando|por\s+que|assinale|marque|julgue|verdadeiro\s+ou\s+falso)\b|\?/i;
const LABELED_OPTION_PREFIX =
  /^(?:\([A-Da-d]\)|[A-Da-d]\s*[).:\-–—])\s+/;
const CORRECT_MARKER_SELECTOR =
  ".correct, .is-correct, .right-answer, [data-correct='true'], [data-is-correct='true'], [aria-checked='true']";

export function inferSlideKind(
  text: string,
  index: number,
): ExtractedSlide["kind"] {
  if (
    /\b(?:gabarito|respostas?(?:\s+corretas?)?|corre[çc][ãa]o)\b/i.test(text) &&
    !/(?:^|\n|\s)[A-Da-d]\s*[).:\-–—]\s+/.test(text)
  ) {
    return "answer_key";
  }
  if (
    /\b(?:quest[ãa]o|pergunta|verdadeiro\s+ou\s+falso)\b/i.test(text) ||
    /(?:^|\n|\s)(?:\([A-Da-d]\)|[A-Da-d]\s*[).:\-–—])\s+/.test(text)
  ) {
    return "quiz";
  }
  return index === 1 ? "cover" : "content";
}

function hasAncestorWithTag(node: Element, stopAt: Element, tagUpper: string): boolean {
  let cur = node.parentElement ?? null;
  while (cur && cur !== stopAt) {
    if (cur.tagName?.toUpperCase() === tagUpper) {
      return true;
    }
    cur = cur.parentElement ?? null;
  }
  return false;
}

function extractNodeLinesPreservingBreaks(node: Element): string[] {
  const childNodes = (node as unknown as { childNodes?: ArrayLike<Node> }).childNodes;
  if (!childNodes || childNodes.length === 0) {
    const fallback = (node.textContent ?? "").replace(/\s+/g, " ").trim();
    return fallback ? [fallback] : [];
  }

  let buffer = "";
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      buffer += n.nodeValue ?? "";
      return;
    }
    if (n.nodeType !== 1) {
      return;
    }
    const el = n as Element;
    const tag = el.tagName?.toUpperCase() ?? "";
    if (tag === "SCRIPT" || tag === "STYLE") {
      return;
    }
    if (tag === "BR") {
      buffer += "\n";
      return;
    }
    const innerChildren = (el as unknown as { childNodes?: ArrayLike<Node> }).childNodes;
    if (innerChildren && innerChildren.length > 0) {
      for (let i = 0; i < innerChildren.length; i += 1) {
        walk(innerChildren[i]!);
      }
    } else {
      buffer += el.textContent ?? "";
    }
    if (tag === "TD" || tag === "TH") {
      buffer += " - ";
    } else if (
      tag === "P" ||
      tag === "DIV" ||
      tag === "LI" ||
      tag === "TR" ||
      tag === "BLOCKQUOTE" ||
      /^H[1-6]$/.test(tag)
    ) {
      buffer += "\n";
    }
  };

  for (let i = 0; i < childNodes.length; i += 1) {
    walk(childNodes[i]!);
  }

  return buffer
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/\s+/g, " ")
        .replace(/(?:\s+-\s*)+$/, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

function isElementMarkedCorrect(el: Element): boolean {
  const cls = typeof el.className === "string" ? el.className : "";
  if (/\b(?:correct|is-correct|right-answer)\b/i.test(cls)) {
    return true;
  }
  const getAttr = el.getAttribute?.bind(el);
  if (
    getAttr?.("data-correct") === "true" ||
    getAttr?.("data-is-correct") === "true" ||
    getAttr?.("aria-checked") === "true"
  ) {
    return true;
  }
  if (typeof el.querySelector === "function") {
    return Boolean(el.querySelector(CORRECT_MARKER_SELECTOR));
  }
  return false;
}

function isOrderedAlphaList(parent: Element | null | undefined, doc: Document): boolean {
  if (!parent || parent.tagName?.toUpperCase() !== "OL") {
    return false;
  }
  const olType = parent.getAttribute?.("type") ?? "";
  const olStyle = parent.getAttribute?.("style") ?? "";
  if (olType === "A" || olType === "a" || /alpha/i.test(olStyle)) {
    return true;
  }
  const computed = doc.defaultView?.getComputedStyle?.(parent)?.listStyleType ?? "";
  return /alpha/i.test(computed);
}

function selectPrimarySlideNodesFromSingleDoc(doc: Document): Element[] {
  let matchedSelector = "";
  let allNodes: Element[] = [];

  for (const selector of SLIDE_SELECTORS) {
    if (typeof doc.querySelectorAll !== "function") {
      break;
    }
    const matched = Array.from(doc.querySelectorAll(selector));
    if (matched.length > 0) {
      matchedSelector = selector;
      allNodes = matched;
      break;
    }
  }

  if (allNodes.length >= 4 && typeof doc.querySelector === "function") {
    const active = doc.querySelector(
      "section.fr-view.slide.current, section.slide.current, .slide.current, .slide.active, [data-slide].active",
    );
    let parent = active?.parentElement ?? null;
    const minDeckNodes = Math.max(2, Math.ceil(allNodes.length / 2));
    for (let depth = 0; parent && depth < 4; depth += 1) {
      if (typeof parent.querySelectorAll === "function") {
        const scoped = Array.from(parent.querySelectorAll(matchedSelector));
        if (scoped.length >= minDeckNodes && scoped.length < allNodes.length) {
          return scoped;
        }
      }
      parent = parent.parentElement ?? null;
    }
  }

  return allNodes;
}

function resolveTargetDocumentAndSlides(doc: Document): {
  targetDoc: Document;
  nodes: Element[];
} {
  const directNodes = selectPrimarySlideNodesFromSingleDoc(doc);
  if (directNodes.length > 0) {
    return { targetDoc: doc, nodes: directNodes };
  }

  if (typeof doc.querySelectorAll === "function") {
    const iframes = Array.from(doc.querySelectorAll("iframe")) as Array<
      Element & { contentDocument?: Document | null }
    >;
    for (const frame of iframes) {
      try {
        const subDoc = frame.contentDocument;
        if (subDoc) {
          const subNodes = selectPrimarySlideNodesFromSingleDoc(subDoc);
          if (subNodes.length > 0) {
            return { targetDoc: subDoc, nodes: subNodes };
          }
        }
      } catch {
        // Cross-origin iframe; ignore safely
      }
    }
  }

  return { targetDoc: doc, nodes: [] };
}

type RawSlideDraft = Omit<ExtractedSlide, "index" | "kind">;

function extractStructuredSlide(
  node: Element,
  doc: Document,
): RawSlideDraft | null {
  const heading = node
    .querySelector?.("h1, h2, h3, [data-slide-title]")
    ?.textContent?.replace(/\s+/g, " ")
    .trim();

  const lines: string[] = [];
  const bulletPoints: string[] = [];
  let detectedCorrectLetter: string | undefined;

  if (typeof node.querySelectorAll === "function") {
    const blockNodes = Array.from(node.querySelectorAll(BLOCK_SELECTOR));
    const leafBlocks = blockNodes.filter((b) => {
      const tag = b.tagName?.toUpperCase() ?? "";
      // Never discard an LI just because Froala wraps its text in <p> or <div>;
      // only skip outer LIs if nested sub-lists exist, and skip <p>/<div> inside LIs.
      if (tag === "LI") {
        return typeof b.querySelector !== "function" || !b.querySelector("li");
      }
      if (hasAncestorWithTag(b, node, "LI") || hasAncestorWithTag(b, node, "TR")) {
        return false;
      }
      if (tag === "TR") {
        return true;
      }
      return (
        typeof b.querySelector !== "function" ||
        !b.querySelector(BLOCK_SELECTOR)
      );
    });

    for (const block of leafBlocks) {
      const extractedLines = extractNodeLinesPreservingBreaks(block);
      if (extractedLines.length === 0) {
        continue;
      }

      if (block.tagName?.toUpperCase() === "LI") {
        let text = extractedLines.join(" ").replace(/\s+/g, " ").trim();
        if (!text) {
          continue;
        }
        const parent = block.parentElement;
        const siblings = parent?.children
          ? Array.from(parent.children).filter(
              (c) => c.tagName?.toUpperCase() === "LI",
            )
          : [];
        const idx = siblings.indexOf(block);
        const alreadyLabeled = LABELED_OPTION_PREFIX.test(text);
        const priorContext = [heading ?? "", ...lines].join(" ");
        const looksLikeQuestionOptions =
          siblings.length >= 2 &&
          siblings.length <= 4 &&
          QUESTION_LIKE_PATTERN.test(priorContext);

        const shouldLabelAsOption =
          !alreadyLabeled &&
          idx >= 0 &&
          idx < 4 &&
          (isOrderedAlphaList(parent, doc) || looksLikeQuestionOptions);

        let optionLetter: string | undefined;
        if (shouldLabelAsOption) {
          optionLetter = ["A", "B", "C", "D"][idx];
          text = `${optionLetter}) ${text}`;
        } else if (alreadyLabeled) {
          const m = text.match(/^\(?([A-Da-d])/);
          optionLetter = m?.[1]?.toUpperCase();
        } else {
          bulletPoints.push(text);
        }

        if (optionLetter && isElementMarkedCorrect(block)) {
          detectedCorrectLetter = optionLetter;
        }

        lines.push(text);
        continue;
      }

      for (const subLine of extractedLines) {
        lines.push(subLine);
      }
    }
  }

  if (heading && lines.length > 1 && lines[0] === heading) {
    lines.shift();
  }

  if (
    detectedCorrectLetter &&
    !lines.some((l) => /^\s*(?:gabarito|resposta)/i.test(l))
  ) {
    lines.push(`Gabarito: ${detectedCorrectLetter}`);
  }

  const fallbackLines =
    lines.length > 0 ? lines : extractNodeLinesPreservingBreaks(node);
  const rawText = fallbackLines.join("\n").trim();

  const imgEl = node.querySelector?.("img") as
    | (Element & { src?: string })
    | null
    | undefined;
  const rawImg = (imgEl?.src || imgEl?.getAttribute?.("src") || "").trim();
  const imageUrl = /^(?:https?:\/\/|\/demos\/)/i.test(rawImg)
    ? rawImg
    : undefined;

  if (!rawText && !heading) {
    return null;
  }

  return {
    ...(heading ? { title: heading } : {}),
    ...(rawText ? { bodyText: rawText } : {}),
    ...(bulletPoints.length > 0 ? { bulletPoints } : {}),
    ...(imageUrl ? { imageUrl } : {}),
  };
}

function slideSignature(slide: RawSlideDraft): string {
  const t = (slide.title ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const b = (slide.bodyText ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return `${t}|${b}`;
}

function deduplicateSlides(drafts: RawSlideDraft[]): ExtractedSlide[] {
  let working = drafts;
  if (working.length >= 4 && working.length % 2 === 0) {
    const half = working.length / 2;
    let allMatch = true;
    for (let i = 0; i < half; i += 1) {
      if (slideSignature(working[i]!) !== slideSignature(working[i + half]!)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      working = working.slice(0, half);
    }
  }

  const seenLong = new Set<string>();
  const unique: ExtractedSlide[] = [];
  let prevSig = "";

  for (const item of working) {
    const sig = slideSignature(item);
    if (!sig || sig === "|") {
      continue;
    }
    if (sig === prevSig) {
      continue;
    }
    if (sig.length >= 20 && seenLong.has(sig)) {
      continue;
    }
    prevSig = sig;
    if (sig.length >= 20) {
      seenLong.add(sig);
    }

    const index = unique.length + 1;
    const combinedText = [item.title ?? "", item.bodyText ?? ""]
      .filter(Boolean)
      .join("\n");
    unique.push({
      index,
      kind: inferSlideKind(combinedText, index),
      ...item,
    });
  }

  return unique;
}

export function extractSlidesFromDocument(doc: Document): ExtractedSlide[] {
  const { targetDoc, nodes } = resolveTargetDocumentAndSlides(doc);
  const drafts: RawSlideDraft[] = [];

  for (const node of nodes) {
    const extracted = extractStructuredSlide(node, targetDoc);
    if (extracted) {
      drafts.push(extracted);
    }
  }

  const slides = deduplicateSlides(drafts);
  if (slides.length > 0) {
    return slides;
  }

  // Generic visible text fallback
  const container = targetDoc.querySelector?.("main") ?? targetDoc.body;
  const fallbackLines = container
    ? extractNodeLinesPreservingBreaks(container)
    : [];
  const fallbackText = fallbackLines.join("\n").trim();
  if (!fallbackText) {
    return [];
  }

  const chunks = fallbackText
    .split(/(?=(?:Slide|Quest[ãa]o)\s+\d+)/i)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);

  const effectiveChunks = chunks.length > 0 ? chunks : [fallbackText];
  return effectiveChunks.map((chunk, idx) => ({
    index: idx + 1,
    kind: inferSlideKind(chunk, idx + 1),
    bodyText: chunk,
  }));
}

export function resolveLessonId(pathname: string): string {
  const match = pathname.match(/\/(?:slide|slides|aula|lessons?)\/([a-zA-Z0-9_-]+)/i);
  if (match?.[1]) {
    return `stacy_${match[1]}`;
  }
  return `bm_${Date.now().toString(36)}`;
}

function isGenericPlatformTitle(rawTitle: string | undefined): boolean {
  if (!rawTitle) {
    return true;
  }
  return /^e-stacy\b/i.test(rawTitle.trim());
}

export function resolveLessonTitle(doc: Document, slides: ExtractedSlide[]): string {
  const firstSlideTitle = slides[0]?.title?.trim();
  if (firstSlideTitle) {
    return firstSlideTitle;
  }

  const pageH1 = doc.querySelector?.("h1")?.textContent?.replace(/\s+/g, " ").trim();
  if (pageH1 && !isGenericPlatformTitle(pageH1)) {
    return pageH1;
  }

  const docTitle = doc.title?.trim();
  if (docTitle && !isGenericPlatformTitle(docTitle)) {
    return docTitle;
  }

  const firstLine = slides[0]?.bodyText?.split("\n")[0]?.trim();
  if (firstLine) {
    return firstLine.slice(0, 120);
  }

  return docTitle || "Aula E-Stacy";
}

export function buildLessonPayloadFromWindow(
  win: Pick<Window, "document" | "location">,
): BookmarkletLessonPayload | null {
  const slides = extractSlidesFromDocument(win.document);
  if (slides.length === 0) {
    return null;
  }

  const lessonId = resolveLessonId(win.location.pathname ?? "");
  const title = resolveLessonTitle(win.document, slides);

  return {
    schemaVersion: "1.0",
    source: "bookmarklet",
    lesson: {
      id: lessonId,
      title,
      language: "pt-BR",
    },
    slides,
    ...(win.location.protocol === "https:" ||
    win.location.hostname === "localhost" ||
    win.location.hostname === "127.0.0.1"
      ? { returnUrl: win.location.href }
      : {}),
  };
}

export function runBookmarklet(
  lousaOrigin: string = DEFAULT_LOUSA_ORIGIN,
  win: Window = window,
): LaunchHandle | null {
  if (!isAllowedBookmarkletHost(win.location.hostname)) {
    win.alert(
      "Este Bookmarklet só pode ser executado em aulas da E-Stacy (*.e-stacy.com.br) ou em ambiente local (localhost).",
    );
    return null;
  }

  const payload = buildLessonPayloadFromWindow(win);
  if (!payload) {
    win.alert("Nenhum conteúdo de slide foi encontrado nesta página.");
    return null;
  }

  return launchLousaViva(payload, lousaOrigin, win);
}

/**
 * Produces the raw self-contained JS snippet (usable both as a `javascript:` bookmarklet
 * and as a DevTools Console fallback when host CSP blocks `javascript:` URLs).
 * Sends the extracted payload via `#payload=<base64url>` so it succeeds even when
 * `Cross-Origin-Opener-Policy` sets `window.opener = null`.
 */
export function buildBookmarkletCode(
  lousaOrigin: string = DEFAULT_LOUSA_ORIGIN,
): string {
  const safeOrigin = lousaOrigin.trim().replace(/\/+$/, "");
  return [
    `(()=>{`,
    `let o=${JSON.stringify(safeOrigin)},h=location.hostname.toLowerCase(),qa=(r,s)=>[...r.querySelectorAll(s)];`,
    `if(h!=='e-stacy.com.br'&&!h.endsWith('.e-stacy.com.br')&&h!=='localhost'&&h!=='127.0.0.1')return alert('Abra em e-stacy.com.br');`,
    `let qs=['section.fr-view.slide','[data-slide]','.stacy-slide','section.slide','.slide'],nl='\\x0a',ws=s=>(s||'').replace(/[ \\t\\r]+/g,' ').trim();`,
    `let pick=d=>{let s='',e=[];for(let q of qs){e=qa(d,q);if(e.length){s=q;break;}}if(e.length>=4){let pa=d.querySelector('.slide.current,.slide.active')?.parentElement,mn=Math.ceil(e.length/2);for(let i=0;pa&&i<4;i++,pa=pa.parentElement){let sc=qa(pa,s);if(sc.length>=mn&&sc.length<e.length){e=sc;break;}}}return e;};`,
    `let doc=document,els=pick(doc);for(let f of qa(doc,'iframe')){if(els.length)break;try{let fd=f.contentDocument;if(fd&&(els=pick(fd)).length)doc=fd;}catch{}}`,
    `let tx=n=>{if(!n.cloneNode)return ws(n.textContent);let c=n.cloneNode(1),q=(s,f)=>qa(c,s).forEach(f);q('script,style',x=>x.remove());q('br',x=>x.replaceWith(nl));q('td,th',x=>x.append(' - '));q('h1,h2,h3,h4,p,li,blockquote,tr,div',x=>x.append(nl));return c.textContent||'';};`,
    `let dr=[];for(let el of els){let hd=ws(el.querySelector('h1,h2,h3,[data-slide-title]')?.textContent),ck='',ln=tx(el).split(nl).map(l=>ws(l).replace(/(?:\\s+-\\s*)+$/,'')).filter(Boolean);`,
    `for(let li of(el.querySelectorAll?.('li')||[])){if(li.querySelector?.('li'))continue;let lt='',ltx=ws(li.textContent),pr=li.parentElement,sb=[...(pr?.children||[])].filter(x=>x.tagName==='LI'),ix=sb.indexOf(li),lb=/^(?:\\([A-Da-d]\\)|[A-Da-d]\\s*[).:\\-])\\s+/.test(ltx),al=pr?.tagName==='OL'&&(/^[Aa]$/.test(pr.getAttribute('type')||'')||/alpha/i.test(pr.getAttribute('style')||'')),ql=sb.length>=2&&sb.length<=4&&/\\?|quest|pergunt|qual|assinale/i.test(hd+' '+ln.join(' '));`,
    `if(!lb&&ix>=0&&ix<4&&(al||ql)){lt='ABCD'[ix];let p0=ln.indexOf(ltx);if(p0>=0)ln[p0]=lt+') '+ltx;else ln.push(lt+') '+ltx);}else if(lb)lt=ltx.replace(/^\\(?/,'')[0].toUpperCase();`,
    `if(lt&&(/correct/i.test(li.className||'')||li.getAttribute?.('data-correct')==='true'))ck=lt;}`,
    `if(hd&&ln.length>1&&ln[0]===hd)ln.shift();if(ck)ln.push('Gabarito: '+ck);`,
    `let bt=ln.join(nl),im=el.querySelector('img'),iu=ws(im?.src||im?.getAttribute?.('src'));if(bt||hd)dr.push({title:hd||void 0,bodyText:bt||void 0,imageUrl:/^https?:\\/\\//i.test(iu)?iu:void 0});}`,
    `let sn={},sl=[],pv='';for(let d of dr){let sg=ws((d.title||'')+'|'+(d.bodyText||'')).toLowerCase();if(sg==='|'||sg===pv||(sg.length>=12&&sn[sg]))continue;pv=sg;if(sg.length>=12)sn[sg]=1;sl.push({index:sl.length+1,...d});}`,
    `if(!sl.length){let m=doc.querySelector('main')||doc.body,ft=m?tx(m).split(nl).map(ws).filter(Boolean).join(nl):'';if(ft)sl.push({index:1,bodyText:ft});}`,
    `if(!sl.length)return alert('Sem slides.');`,
    `let sm=location.pathname.match(/\\/(?:slides?|aula|lessons?)\\/([\\w-]+)/i),lid=sm?'stacy_'+sm[1]:'bm_'+Date.now().toString(36),dt=ws(doc.title),tt=sl[0].title||(!/^e-stacy\\b/i.test(dt)&&dt)||(sl[0].bodyText||'').split(nl)[0].slice(0,120)||'Aula';`,
    `let p={schemaVersion:'1.0',source:'bookmarklet',lesson:{id:lid,title:tt,language:'pt-BR'},slides:sl,returnUrl:location.href};`,
    `let b64=btoa(Array.from(new TextEncoder().encode(JSON.stringify(p)),b=>String.fromCharCode(b)).join('')).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');`,
    `if(!window.open(o+'/launch?mode=fragment#payload='+b64,'_blank'))alert('Permita pop-ups.');`,
    `})();`,
  ].join("");
}

/**
 * Produces a compact (< 4 KB) self-contained bookmarklet URI calibrated for E-Stacy Froala decks.
 */
export function buildBookmarkletHref(
  lousaOrigin: string = DEFAULT_LOUSA_ORIGIN,
): string {
  const code = buildBookmarkletCode(lousaOrigin);
  const encoded = encodeURI(code)
    .replace(/\?/g, "%3F")
    .replace(/#/g, "%23");
  return `javascript:${encoded}`;
}

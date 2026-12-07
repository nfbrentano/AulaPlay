import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import {
  buildBookmarkletHref,
  extractSlidesFromDocument,
  isAllowedBookmarkletHost,
  launchLousaViva,
  runBookmarklet,
} from "../index.js";

describe("@lousa-viva/stacy-connector", () => {
  it("CT06: completes postMessage handshake without using '*' as targetOrigin", () => {
    const listeners = new Map<string, Array<(event: MessageEvent<unknown>) => void>>();
    const postMessageSpy = vi.fn();
    const fakePopup = {
      postMessage: postMessageSpy,
    } as unknown as Window;

    const fakeWindow = {
      location: { origin: "https://beta.e-stacy.com.br" },
      open: vi.fn(() => fakePopup),
      addEventListener: vi.fn(
        (type: string, cb: (event: MessageEvent<unknown>) => void) => {
          const list = listeners.get(type) ?? [];
          list.push(cb);
          listeners.set(type, list);
        },
      ),
      removeEventListener: vi.fn(
        (type: string, cb: (event: MessageEvent<unknown>) => void) => {
          const list = listeners.get(type) ?? [];
          listeners.set(
            type,
            list.filter((fn) => fn !== cb),
          );
        },
      ),
    } as unknown as Window;

    const payload = { schemaVersion: "1.0", lesson: { id: "1", title: "Teste" }, slides: [] };
    const handle = launchLousaViva(
      payload,
      "https://lousa.stacy-addons.app",
      fakeWindow,
    );

    expect(fakeWindow.open).toHaveBeenCalledWith(
      expect.stringContaining(
        `https://lousa.stacy-addons.app/launch?mode=postmessage&nonce=${encodeURIComponent(handle.nonce)}`,
      ),
      "_blank",
    );

    const messageHandler = listeners.get("message")?.[0];
    expect(messageHandler).toBeDefined();

    // Unauthorized origin must be ignored
    messageHandler!({
      origin: "https://evil.example.com",
      data: { type: "LOUSA_READY", nonce: handle.nonce },
    } as MessageEvent<unknown>);
    expect(postMessageSpy).not.toHaveBeenCalled();

    // Valid origin & nonce triggers payload push exclusively to targetOrigin
    messageHandler!({
      origin: "https://lousa.stacy-addons.app",
      data: { type: "LOUSA_READY", nonce: handle.nonce },
    } as MessageEvent<unknown>);
    expect(postMessageSpy).toHaveBeenCalledWith(
      {
        type: "STACY_LESSON_PAYLOAD",
        nonce: handle.nonce,
        payload,
      },
      "https://lousa.stacy-addons.app",
    );

    // Ack removes listener
    messageHandler!({
      origin: "https://lousa.stacy-addons.app",
      data: { type: "LOUSA_ACK", nonce: handle.nonce },
    } as MessageEvent<unknown>);
    expect(fakeWindow.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("CT10: enforces zero runtime deps, README presence, and <5KB gzip connector / <4KB bookmarklet", () => {
    const pkgRoot = resolve(process.cwd());
    const pkgJson = JSON.parse(
      readFileSync(resolve(pkgRoot, "package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };

    expect(Object.keys(pkgJson.dependencies ?? {})).toHaveLength(0);
    expect(existsSync(resolve(pkgRoot, "README.md"))).toBe(true);

    const bookmarklet = buildBookmarkletHref("https://lousa.stacy-addons.app");
    expect(bookmarklet.startsWith("javascript:")).toBe(true);
    expect(Buffer.byteLength(bookmarklet, "utf8")).toBeLessThan(4 * 1024);

    // Also verify built connector bundle if dist exists
    const builtConnectorPath = resolve(pkgRoot, "dist/stacy-lousa-connector.min.js");
    if (existsSync(builtConnectorPath)) {
      const gzipBytes = gzipSync(readFileSync(builtConnectorPath)).byteLength;
      expect(gzipBytes).toBeLessThan(5 * 1024);
    }
  });

  it("CT14: validates bookmarklet domain allowlist and extracts slides on allowed hosts", () => {
    expect(isAllowedBookmarkletHost("beta.e-stacy.com.br")).toBe(true);
    expect(isAllowedBookmarkletHost("localhost")).toBe(true);
    expect(isAllowedBookmarkletHost("evil.com")).toBe(false);

    const alertSpy = vi.fn();
    const openSpy = vi.fn();
    const blockedWindow = {
      location: { hostname: "evil.example.com", origin: "https://evil.example.com", href: "https://evil.example.com" },
      alert: alertSpy,
      open: openSpy,
    } as unknown as Window;

    const blockedResult = runBookmarklet(
      "https://lousa.stacy-addons.app",
      blockedWindow,
    );
    expect(blockedResult).toBeNull();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).not.toHaveBeenCalled();

    const fakeSlides = [
      {
        textContent: "Sistema Solar — Aula 6º Ano",
        querySelector: (sel: string) =>
          sel.includes("h1") ? { textContent: "Sistema Solar" } : null,
      },
      {
        textContent: "Qual o maior planeta? A) Terra B) Júpiter C) Marte D) Vênus",
        querySelector: () => null,
      },
    ];
    const fakeDocument = {
      title: "Sistema Solar",
      querySelectorAll: (sel: string) => (sel === "[data-slide]" ? fakeSlides : []),
      querySelector: (sel: string) => (sel === "h1" ? { textContent: "Sistema Solar" } : null),
    } as unknown as Document;

    const extracted = extractSlidesFromDocument(fakeDocument);
    expect(extracted).toHaveLength(2);
    expect(extracted[1]?.kind).toBe("quiz");

    const allowedWindow = {
      location: {
        hostname: "localhost",
        origin: "http://localhost:3000",
        href: "http://localhost:3000/aula/1",
        protocol: "http:",
      },
      document: fakeDocument,
      alert: vi.fn(),
      open: vi.fn(() => ({ postMessage: vi.fn() })),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as Window;

    const handle = runBookmarklet("http://localhost:3000", allowedWindow);
    expect(handle).not.toBeNull();
    expect(allowedWindow.open).toHaveBeenCalledWith(
      expect.stringContaining("/launch?mode=postmessage"),
      "_blank",
    );
    handle?.cancel();
  });

  it("extracts real E-Stacy Froala section.fr-view.slide decks without duplicates, preserving hidden block lines and /slide/:id metadata", () => {
    function makeBlock(tagName: string, textContent: string, parent?: unknown) {
      return {
        tagName,
        textContent,
        parentElement: parent ?? null,
        querySelector: () => null,
      };
    }

    function makeFroalaSlide(opts: {
      isCurrent?: boolean;
      heading: string;
      paragraphs: string[];
      alphaOptions?: string[];
      imgSrc?: string;
      parent?: unknown;
    }) {
      const h2 = makeBlock("H2", opts.heading);
      const pBlocks = opts.paragraphs.map((p) => makeBlock("P", p));
      const olParent: {
        tagName: string;
        children: ReturnType<typeof makeBlock>[];
        getAttribute: (attr: string) => string | null;
      } = {
        tagName: "OL",
        children: [],
        getAttribute: (attr: string) => (attr === "type" ? "A" : null),
      };
      const liBlocks = (opts.alphaOptions ?? []).map((opt) =>
        makeBlock("LI", opt, olParent),
      );
      olParent.children = liBlocks;

      const allBlocks = [h2, ...pBlocks, ...liBlocks];
      // Simulate hidden slide concatenating textContent without newlines
      const concatenatedText = allBlocks.map((b) => b.textContent).join("");

      return {
        className: opts.isCurrent ? "fr-view slide current" : "fr-view slide",
        parentElement: opts.parent ?? null,
        innerText: "", // hidden slide in browser returns ""
        textContent: concatenatedText,
        querySelector: (sel: string) => {
          if (sel.includes("h1")) return h2;
          if (sel === "img" && opts.imgSrc) {
            return { src: opts.imgSrc, getAttribute: () => opts.imgSrc };
          }
          return null;
        },
        querySelectorAll: (sel: string) =>
          sel.includes("p") ? allBlocks : [],
      };
    }

    const mainDeckContainer: {
      parentElement: null;
      querySelectorAll: (sel: string) => unknown[];
    } = {
      parentElement: null,
      querySelectorAll: () => [],
    };
    const sidebarContainer = {
      parentElement: null,
      querySelectorAll: () => [],
    };

    const mainSlides = [
      makeFroalaSlide({
        isCurrent: true,
        heading: "A Revolução Francesa: Transformação e Legado",
        paragraphs: [
          "Explore as causas, eventos e consequências da Revolução Francesa.",
        ],
        imgSrc: "https://om-upload-files.s3.amazonaws.com/rev-francesa.png",
        parent: mainDeckContainer,
      }),
      makeFroalaSlide({
        heading: "Questão 1: Qual evento marcou o início simbólico da Revolução?",
        paragraphs: ["Gabarito: B"],
        alphaOptions: [
          "Congresso de Viena",
          "Queda da Bastilha em 1789",
          " Era Napoleônica",
          "Tratado de Versalhes",
        ],
        parent: mainDeckContainer,
      }),
    ];
    mainDeckContainer.querySelectorAll = (sel: string) =>
      sel === "section.fr-view.slide" ? mainSlides : [];

    // Duplicate thumbnail previews in sidebar (simulating 2x slideLikeCount)
    const previewClones = mainSlides.map((s) => ({
      ...s,
      className: "fr-view slide",
      parentElement: sidebarContainer,
    }));

    const eStacyDoc = {
      title: "E-Stacy Edtech - Professor",
      querySelector: (sel: string) => {
        if (sel.includes(".current")) return mainSlides[0];
        return null;
      },
      querySelectorAll: (sel: string) =>
        sel === "section.fr-view.slide"
          ? [...previewClones, ...mainSlides]
          : [],
    } as unknown as Document;

    const slides = extractSlidesFromDocument(eStacyDoc);
    expect(slides).toHaveLength(2);
    expect(slides[0]?.title).toBe(
      "A Revolução Francesa: Transformação e Legado",
    );
    expect(slides[0]?.imageUrl).toBe(
      "https://om-upload-files.s3.amazonaws.com/rev-francesa.png",
    );
    expect(slides[1]?.kind).toBe("quiz");
    expect(slides[1]?.bodyText).toContain("A) Congresso de Viena");
    expect(slides[1]?.bodyText).toContain("B) Queda da Bastilha em 1789");
    expect(slides[1]?.bodyText).toContain("\n");

    const listeners: Array<(event: MessageEvent<unknown>) => void> = [];
    const popupPostMessage = vi.fn();
    const eStacyWin = {
      location: {
        hostname: "beta.e-stacy.com.br",
        origin: "https://beta.e-stacy.com.br",
        pathname: "/pt/app/slide/43118",
        href: "https://beta.e-stacy.com.br/pt/app/slide/43118#slide=1",
        protocol: "https:",
      },
      document: eStacyDoc,
      alert: vi.fn(),
      open: vi.fn(() => ({ postMessage: popupPostMessage })),
      addEventListener: vi.fn(
        (_t: string, cb: (event: MessageEvent<unknown>) => void) => {
          listeners.push(cb);
        },
      ),
      removeEventListener: vi.fn(),
    } as unknown as Window;

    const handle = runBookmarklet("http://localhost:3000", eStacyWin);
    expect(handle).not.toBeNull();
    listeners[0]!({
      origin: "http://localhost:3000",
      data: { type: "LOUSA_READY", nonce: handle!.nonce },
    } as MessageEvent<unknown>);

    expect(popupPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "STACY_LESSON_PAYLOAD",
        payload: expect.objectContaining({
          lesson: {
            id: "stacy_43118",
            title: "A Revolução Francesa: Transformação e Legado",
            language: "pt-BR",
          },
        }),
      }),
      "http://localhost:3000",
    );
    handle?.cancel();
  });

  it("handles Froala <li><p> options, virtualized 2-slide stage vs full deck, and executes decoded bookmarklet via #payload=", () => {
    // 1. Froala <li><p>...</p></li> inside <ol type="A"> + virtualized 2-slide stage vs 6-slide deck
    const makeLiWithNestedP = (text: string, olParent: unknown, isCorrect = false) => {
      const innerP = {
        nodeType: 1,
        tagName: "P",
        textContent: text,
        parentElement: null as unknown,
        querySelector: () => null,
      };
      const li = {
        nodeType: 1,
        tagName: "LI",
        className: isCorrect ? "correct" : "",
        textContent: text,
        childNodes: [innerP],
        parentElement: olParent,
        getAttribute: () => null,
        querySelector: (sel: string) => (sel.includes("p") ? innerP : null),
      };
      innerP.parentElement = li;
      return li;
    };

    const olNode: {
      tagName: string;
      children: unknown[];
      getAttribute: (name: string) => string | null;
    } = {
      tagName: "OL",
      children: [],
      getAttribute: (name: string) => (name === "type" ? "A" : null),
    };
    const liNodes = [
      makeLiWithNestedP("Mercúrio", olNode),
      makeLiWithNestedP("Marte", olNode, true),
      makeLiWithNestedP("Júpiter", olNode),
      makeLiWithNestedP("Saturno", olNode),
    ];
    olNode.children = liNodes;

    const fullDeckSlides = Array.from({ length: 5 }, (_, idx) => {
      const h2 = {
        nodeType: 1,
        tagName: "H2",
        textContent: `Slide Expositivo ${idx + 1}`,
        parentElement: null,
        querySelector: () => null,
      };
      const p = {
        nodeType: 1,
        tagName: "P",
        textContent: `Explicação única do tópico ${idx + 1} sobre astronomia planetária.`,
        parentElement: null,
        querySelector: () => null,
      };
      return {
        className: idx === 0 ? "fr-view slide" : "fr-view slide",
        parentElement: null,
        textContent: `${h2.textContent} ${p.textContent}`,
        querySelector: (sel: string) => (sel.includes("h1") ? h2 : null),
        querySelectorAll: (sel: string) => (sel.includes("p") ? [h2, p] : []),
      };
    });

    const quizHeading = {
      nodeType: 1,
      tagName: "H2",
      textContent: "Questão Final: Qual é o Planeta Vermelho?",
      parentElement: null,
      querySelector: () => null,
    };
    const quizSlide = {
      className: "fr-view slide",
      parentElement: null,
      textContent: "Questão Final",
      querySelector: (sel: string) => (sel.includes("h1") ? quizHeading : null),
      querySelectorAll: (sel: string) => {
        if (sel === "li") return liNodes;
        if (sel.includes("li")) {
          return [
            quizHeading,
            ...liNodes.flatMap((li) => [li, li.childNodes[0]!]),
          ];
        }
        return [];
      },
    };

    const virtualizedStage: {
      parentElement: null;
      querySelectorAll: (sel: string) => unknown[];
    } = {
      parentElement: null,
      querySelectorAll: () => [],
    };
    const stageSlides = fullDeckSlides.slice(0, 2).map((s, idx) => ({
      ...s,
      className: idx === 0 ? "fr-view slide current" : "fr-view slide",
      parentElement: virtualizedStage,
    }));
    virtualizedStage.querySelectorAll = (sel: string) =>
      sel === "section.fr-view.slide" ? stageSlides : [];

    const allDomSlides = [...stageSlides, ...fullDeckSlides, quizSlide];
    const virtualizedDoc = {
      title: "E-Stacy - Sistema Solar",
      querySelector: (sel: string) =>
        sel.includes(".current") ? stageSlides[0] : null,
      querySelectorAll: (sel: string) =>
        sel === "section.fr-view.slide" ? allDomSlides : [],
    } as unknown as Document;

    const extracted = extractSlidesFromDocument(virtualizedDoc);
    // Must keep all 6 unique slides instead of shrinking to the 2-slide virtualized stage!
    expect(extracted).toHaveLength(6);
    const extractedQuiz = extracted[5]!;
    expect(extractedQuiz.bodyText).toContain("A) Mercúrio");
    expect(extractedQuiz.bodyText).toContain("B) Marte");
    expect(extractedQuiz.bodyText).toContain("Gabarito: B");

    // 2. Actually execute the decoded `javascript:...` bookmarklet code!
    const href = buildBookmarkletHref("http://localhost:3000");
    const jsCode = decodeURIComponent(href.slice("javascript:".length));
    let openedUrl = "";
    const runner = new Function("window", "document", "location", "alert", jsCode);
    const fakeLoc = {
      hostname: "beta.e-stacy.com.br",
      pathname: "/pt/app/slide/43118",
      href: "https://beta.e-stacy.com.br/pt/app/slide/43118",
    };
    const fakeWin = {
      open: (url: string) => {
        openedUrl = url;
        return {};
      },
    };
    runner(fakeWin, virtualizedDoc, fakeLoc, vi.fn());

    expect(openedUrl).toContain("http://localhost:3000/launch?mode=fragment#payload=");
    const encodedPayload = openedUrl.split("#payload=")[1]!;
    const padded = encodedPayload
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(encodedPayload.length / 4) * 4, "=");
    const decodedJson = JSON.parse(
      Buffer.from(padded, "base64").toString("utf8"),
    ) as {
      lesson: { id: string };
      slides: Array<{ bodyText?: string }>;
    };
    expect(decodedJson.lesson.id).toBe("stacy_43118");
    expect(decodedJson.slides).toHaveLength(6);
    expect(decodedJson.slides[5]?.bodyText).toContain("B) Marte");
    expect(decodedJson.slides[5]?.bodyText).toContain("Gabarito: B");
  });
});

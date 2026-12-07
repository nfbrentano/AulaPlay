import { describe, expect, it } from "vitest";
import {
  buildGoogleDriveDownloadUrl,
  buildGoogleSlidesExportBase,
  detectSlidePlatform,
  extractFromDocumentContext,
  extractGoogleDriveFileId,
  extractGoogleDriveInfo,
  extractGoogleSlidesInfo,
  extractPdfUrlFromDocument,
  extractSlidesFromHtmlPresentMarkup,
} from "../universal-extractor.js";

describe("Universal Browser Slide Extractor", () => {
  it("CT04a: detects Google Slides, Canva, PowerPoint Online, PDFs and generic web pages", () => {
    expect(
      detectSlidePlatform("https://beta.e-stacy.com.br/pt/app/slide/43118"),
    ).toBe("e-stacy");
    expect(
      detectSlidePlatform("https://docs.google.com/presentation/d/1AbCDefGhi/edit"),
    ).toBe("google_slides");
    expect(
      detectSlidePlatform("https://www.canva.com/design/DAGabc/edit"),
    ).toBe("canva");
    expect(
      detectSlidePlatform("https://contoso.sharepoint.com/sites/edu/deck.aspx"),
    ).toBe("powerpoint");
    expect(
      detectSlidePlatform("https://view.officeapps.live.com/op/view.aspx"),
    ).toBe("powerpoint");
    expect(
      detectSlidePlatform("https://universidade.edu.br/materiais/biologia.pdf"),
    ).toBe("pdf");
    expect(
      detectSlidePlatform("https://drive.google.com/file/d/1XyZ9876543210/view"),
    ).toBe("pdf");
    expect(
      detectSlidePlatform("https://slides.com/professora/ciclo-da-agua"),
    ).toBe("web");
  });

  it("CT02 & CT04b: parses Google Slides IDs + /u/N/ multi-account prefixes and Google Drive PDF URLs", () => {
    expect(
      extractGoogleSlidesInfo(
        "https://docs.google.com/presentation/u/0/d/1AbC_dEf123/edit#slide=id.p",
      ),
    ).toEqual({ id: "1AbC_dEf123", isPublished: false, accountPrefix: "/u/0" });

    expect(
      extractGoogleSlidesInfo(
        "https://docs.google.com/presentation/u/2/d/1SchoolDeck/edit",
      ),
    ).toEqual({ id: "1SchoolDeck", isPublished: false, accountPrefix: "/u/2" });

    expect(
      buildGoogleSlidesExportBase({
        id: "1SchoolDeck",
        isPublished: false,
        accountPrefix: "/u/2",
      }),
    ).toBe("https://docs.google.com/presentation/u/2/d/1SchoolDeck");

    expect(
      extractGoogleSlidesInfo(
        "https://docs.google.com/presentation/d/e/2PACX-1vPubId/pub",
      ),
    ).toEqual({ id: "2PACX-1vPubId", isPublished: true, accountPrefix: "" });

    expect(
      extractGoogleDriveFileId(
        "https://drive.google.com/file/d/1XyZ9876543210/view?usp=sharing",
      ),
    ).toBe("1XyZ9876543210");

    expect(
      extractGoogleDriveInfo(
        "https://drive.google.com/u/1/file/d/1XyZ9876543210/view?usp=sharing",
      ),
    ).toEqual({ id: "1XyZ9876543210", accountPrefix: "/u/1" });

    expect(
      buildGoogleDriveDownloadUrl({
        id: "1XyZ9876543210",
        accountPrefix: "/u/1",
      }),
    ).toBe(
      "https://drive.google.com/u/1/uc?export=download&id=1XyZ9876543210",
    );
  });

  it("CT04c: extracts PDF embeds, Google Slides metadata, Canva vision fallback, and Reveal.js decks", () => {
    const fakeEmbedDoc = {
      title: "Apostila PDF",
      querySelector: (sel: string) =>
        sel.includes("embed") ? { src: "/assets/aula-historia.pdf" } : null,
    } as unknown as Document;

    expect(
      extractPdfUrlFromDocument(
        fakeEmbedDoc,
        "https://portal.escola.edu.br/aula/3",
      ),
    ).toBe("https://portal.escola.edu.br/assets/aula-historia.pdf");

    const gSlidesRes = extractFromDocumentContext(
      {
        location: {
          href: "https://docs.google.com/presentation/d/1AbC_dEf123/edit",
          hostname: "docs.google.com",
        } as Location,
      },
      { title: "Revolução Industrial - Apresentações Google" } as Document,
    );
    expect(gSlidesRes.kind).toBe("google_slides");
    if (gSlidesRes.kind === "google_slides") {
      expect(gSlidesRes.presentationId).toBe("1AbC_dEf123");
      expect(gSlidesRes.title).toBe("Revolução Industrial");
    }

    const canvaCanvasDoc = {
      title: "Mapa Mental - Canva",
      querySelectorAll: (sel: string) => (sel === "canvas" ? [{}, {}] : []),
      querySelector: () => null,
    } as unknown as Document;
    const canvaRes = extractFromDocumentContext(
      {
        location: {
          href: "https://www.canva.com/design/DAG123/view",
          hostname: "www.canva.com",
        } as Location,
      },
      canvaCanvasDoc,
    );
    expect(canvaRes.kind).toBe("needs_vision");

    const makeBlock = (tagName: string, textContent: string) => ({
      tagName,
      textContent,
      parentElement: null,
      getAttribute: () => null,
      hasAttribute: () => false,
      querySelector: () => null,
    });
    const revealSlides = [
      {
        parentElement: null,
        getAttribute: () => null,
        querySelectorAll: () => [
          makeBlock("H1", "Ciclo da Água"),
          makeBlock("P", "Evaporação, condensação e precipitação no planeta."),
        ],
      },
      {
        parentElement: null,
        getAttribute: () => null,
        querySelectorAll: () => [
          makeBlock("H2", "Questão 1: O que é evaporação?"),
          makeBlock("LI", "A) Passagem do estado líquido para o gasoso"),
          makeBlock("LI", "B) Solidificação imediata"),
        ],
      },
    ];
    const revealDoc = {
      title: "Ciclo da Água",
      querySelectorAll: (sel: string) =>
        sel === ".reveal .slides > section" ? revealSlides : [],
      querySelector: () => null,
    } as unknown as Document;

    const webRes = extractFromDocumentContext(
      {
        location: {
          href: "https://professor.exemplo.org/ciencias",
          hostname: "professor.exemplo.org",
        } as Location,
      },
      revealDoc,
    );
    expect(webRes.kind).toBe("payload");
    if (webRes.kind === "payload") {
      expect(webRes.platform).toBe("web");
      expect(webRes.payload.slides).toHaveLength(2);
      expect(webRes.payload.slides[1]?.kind).toBe("quiz");
    }

    const htmlPresentPayload = extractSlidesFromHtmlPresentMarkup(
      "<section class='slide-content'><h1>Fotossíntese</h1><p>Clorofila e luz solar.</p></section>",
      "Fotossíntese",
      "https://docs.google.com/presentation/d/1AbC/htmlpresent",
    );
    expect(htmlPresentPayload).not.toBeNull();
    expect(htmlPresentPayload?.slides).toHaveLength(1);
    expect(htmlPresentPayload?.slides[0]?.bodyText).toMatch(
      /Fotossíntese|Clorofila/,
    );

    // 6. PowerPoint Online iframe with accessible slide text vs empty/raster slide
    const pptSlideDoc = {
      title: "Energia Renovável - Microsoft PowerPoint Online",
      querySelectorAll: (sel: string) =>
        sel === ".SlideView"
          ? [
              {
                parentElement: null,
                getAttribute: () => null,
                querySelectorAll: () => [
                  makeBlock("H1", "Fontes de Energia Renovável"),
                  makeBlock(
                    "P",
                    "Energia solar, eólica, hidrelétrica e biomassa são fundamentais para a matriz energética sustentável.",
                  ),
                ],
              },
            ]
          : [],
      querySelector: () => null,
    } as unknown as Document;

    const pptRes = extractFromDocumentContext(
      {
        location: {
          href: "https://view.officeapps.live.com/op/view.aspx?src=aula.pptx",
          hostname: "view.officeapps.live.com",
        } as Location,
      },
      pptSlideDoc,
    );
    expect(pptRes.kind).toBe("payload");
    if (pptRes.kind === "payload") {
      expect(pptRes.platform).toBe("powerpoint");
      expect(pptRes.payload.lesson.title).toBe("Fontes de Energia Renovável");
    }
  });

  it("CT08: ignores noisy UI [aria-label] icons/links outside slide containers", () => {
    const makeNode = (
      tagName: string,
      textContent: string,
      attrs: Record<string, string> = {},
    ) => ({
      tagName,
      textContent,
      parentElement: null,
      getAttribute: (name: string) => attrs[name] ?? null,
      hasAttribute: (name: string) => name in attrs,
      querySelector: () => null,
    });

    const noisySlide = {
      parentElement: null,
      getAttribute: () => null,
      querySelectorAll: (sel: string) => {
        if (sel.includes("h1")) {
          return [
            makeNode("H1", "Revolução Francesa"),
            makeNode("P", "Queda da Bastilha em 1789 e Declaração dos Direitos do Homem."),
            makeNode("A", "", { "aria-label": "Compartilhar esta aula nas redes sociais" }),
            makeNode("DIV", "", { "aria-label": "Abrir menu de configurações" }),
          ];
        }
        return [];
      },
    };

    const doc = {
      title: "Revolução Francesa",
      querySelectorAll: (sel: string) =>
        sel === "article.slide" ? [noisySlide] : [],
      querySelector: () => null,
    } as unknown as Document;

    const result = extractFromDocumentContext(
      {
        location: {
          href: "https://portal.escola.edu.br/historia/revolucao-francesa",
          hostname: "portal.escola.edu.br",
        } as Location,
      },
      doc,
    );

    expect(result.kind).toBe("payload");
    if (result.kind === "payload") {
      const joined = result.payload.slides
        .map((s) => `${s.title} ${s.bodyText}`)
        .join(" ");
      expect(joined).toContain("Queda da Bastilha");
      expect(joined).not.toContain("Compartilhar");
      expect(joined).not.toContain("configurações");
    }
  });
});

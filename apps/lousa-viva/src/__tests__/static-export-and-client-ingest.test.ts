import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildApiUrl,
  ingestCanonicalPayloadClient,
  ingestDeckClient,
  ingestPlainTextClient,
  ingestSlideImagesWithKeyClient,
  shouldUseClientSideIngest,
  STATIC_VISION_GUIDANCE_MESSAGE,
} from "@/lib/client-ingest";
import { resolveDynamicRouteParam } from "@/lib/route-params";

const ORIGINAL_STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT;
const ORIGINAL_API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL;

afterEach(() => {
  if (ORIGINAL_STATIC === undefined) {
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
  } else {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = ORIGINAL_STATIC;
  }
  if (ORIGINAL_API_BASE === undefined) {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  } else {
    process.env.NEXT_PUBLIC_API_BASE_URL = ORIGINAL_API_BASE;
  }
});

describe("Static export client-side ingest & Firebase Hosting config", () => {
  it("toggles client-side ingest when NEXT_PUBLIC_STATIC_EXPORT=true without BFF", () => {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = "true";
    delete process.env.NEXT_PUBLIC_API_BASE_URL;

    expect(shouldUseClientSideIngest()).toBe(true);
    expect(buildApiUrl("/api/ingest/vision")).toBe("/api/ingest/vision");

    process.env.NEXT_PUBLIC_API_BASE_URL = "https://bff.aulaplay.example.com/";
    expect(shouldUseClientSideIngest()).toBe(false);
    expect(buildApiUrl("/api/ingest/vision")).toBe(
      "https://bff.aulaplay.example.com/api/ingest/vision",
    );
  });

  it("CT05: exposes clear PT-BR guidance message when vision capture has no BFF or AI key", () => {
    expect(STATIC_VISION_GUIDANCE_MESSAGE).toContain("/admin");
    expect(STATIC_VISION_GUIDANCE_MESSAGE).toContain(".pptx");
    expect(STATIC_VISION_GUIDANCE_MESSAGE).toContain("Aulas Demo");
  });

  it("extracts questions from slide images using Gemini key (with markdown fence resilience)", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: [
                      "```json",
                      JSON.stringify({
                        title: "Ciclo da Água",
                        questions: [
                          {
                            prompt: "Qual processo transforma água líquida em vapor?",
                            options: ["Condensação", "Evaporação", "Precipitação", "Infiltração"],
                            correctIndex: 1,
                            explanation: "O calor do sol promove a evaporação.",
                          },
                        ],
                      }),
                      "```",
                    ].join("\n"),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await ingestSlideImagesWithKeyClient(
      [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/" }],
      { apiKey: "AIzaSyTestKey123456", model: "gemini-3.5-flash-lite", targetCount: 4 },
    );

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Ciclo da Água");
    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("B");
    fetchMock.mockRestore();
  });

  it("extracts questions from slide images when Gemini returns pure JSON without markdown fence", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Sistema Solar",
                      questions: [
                        {
                          prompt: "Qual é o maior planeta do Sistema Solar?",
                          options: ["Terra", "Marte", "Júpiter", "Vênus"],
                          correctIndex: 2,
                          explanation: "Júpiter é o maior planeta do Sistema Solar.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await ingestSlideImagesWithKeyClient(
      [{ dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" }],
      { apiKey: "AIzaSyTestKey123456", model: "gemini-3.5-flash-lite", targetCount: 4 },
    );

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Sistema Solar");
    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("C");
    fetchMock.mockRestore();
  });

  it("surfaces detailed Gemini API error messages when request fails", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { message: "API key not valid" } }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(
      ingestSlideImagesWithKeyClient(
        [{ dataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/" }],
        { apiKey: "invalid_key_123", model: "gemini-3.5-flash-lite" },
      ),
    ).rejects.toThrow("API key not valid");
    fetchMock.mockRestore();
  });

  it("extracts a GameDeck and PublicGameSession from plain text in browser mode", async () => {
    const sampleText = [
      "Fotossíntese — 7º Ano",
      "A fotossíntese é o processo pelo qual plantas produzem glicose usando luz solar, água e gás carbônico.",
      "",
      "Questão 1: Qual organela celular realiza a fotossíntese nas plantas?",
      "A) Mitocôndria",
      "B) Cloroplasto",
      "C) Ribossomo",
      "D) Lisossomo",
      "Resposta: B",
    ].join("\n");

    const result = await ingestPlainTextClient(sampleText, {
      targetCount: 4,
      titleOverride: "Fotossíntese",
    });

    expect(result.sessionId).toMatch(/^sess_/);
    expect(result.gameDeck.title).toBe("Fotossíntese");
    expect(result.gameDeck.questions.length).toBeGreaterThanOrEqual(1);
    expect(result.publicSession.gameDeck.deckId).toBe(result.gameDeck.deckId);

    const reopened = ingestDeckClient(result.gameDeck);
    expect(reopened.sessionId).not.toBe(result.sessionId);
    expect(reopened.publicSession.gameDeck.title).toBe("Fotossíntese");
  });

  it("ingests canonical lesson payload JSON client-side", async () => {
    const result = await ingestCanonicalPayloadClient(
      {
        schemaVersion: "1.0",
        source: "manual_import",
        lesson: {
          id: "lsn_client_1",
          title: "Frações Equivalentes",
          subject: "Matemática",
          grade: "5º Ano",
          language: "pt-BR",
        },
        slides: [
          {
            index: 1,
            kind: "quiz",
            title: "Frações",
            bodyText: "Qual fração é equivalente a 1/2?",
            structuredQuiz: {
              question: "Qual fração é equivalente a 1/2?",
              options: ["1/3", "2/4", "3/5", "4/9"],
              correctIndex: 1,
            },
          },
        ],
      },
      { targetCount: 4 },
    );

    expect(result.gameDeck.questions[0]?.correctOptionId).toBe("B");
  });

  it("resolves dynamic route params from static placeholder when pathname is absent", () => {
    expect(
      resolveDynamicRouteParam("sess_123", "session", /^\/lobby\/([^/]+)/),
    ).toBe("sess_123");
    expect(
      resolveDynamicRouteParam("session", "session", /^\/lobby\/([^/]+)/),
    ).toBe("");
    expect(
      resolveDynamicRouteParam("482910", "000000", /^\/j\/([^/]+)/),
    ).toBe("482910");
  });

  it("CT07: validates firebase.json hosting rewrites/headers and extension manifest permissions", () => {
    const repoRoot = path.resolve(process.cwd(), "..", "..");
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "firebase.json"), "utf8"),
    ) as {
      hosting?: {
        public?: string;
        cleanUrls?: boolean;
        rewrites?: Array<{ source: string; destination: string }>;
        headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
    };

    expect(firebaseJson.hosting?.public).toBe("apps/lousa-viva/out");
    expect(firebaseJson.hosting?.cleanUrls).toBe(true);
    expect(firebaseJson.hosting?.rewrites).toEqual(
      expect.arrayContaining([
        { source: "/lobby/**", destination: "/lobby/session.html" },
        { source: "/play/**", destination: "/play/session.html" },
        { source: "/results/**", destination: "/results/session.html" },
        { source: "/j/**", destination: "/j/000000.html" },
      ]),
    );

    const manifest = JSON.parse(
      fs.readFileSync(
        path.join(repoRoot, "packages", "stacy-extension", "src", "manifest.json"),
        "utf8",
      ),
    ) as { host_permissions?: string[] };
    expect(manifest.host_permissions).toContain("https://aulaplay-web.web.app/*");
    expect(manifest.host_permissions).toContain("https://aulaplay-web.firebaseapp.com/*");

    const workflow = fs.readFileSync(
      path.join(repoRoot, ".github", "workflows", "firebase-deploy.yml"),
      "utf8",
    );
    expect(workflow).toContain("aulaplay-web");
    expect(workflow).toContain("scan-static-secrets.mjs");
    expect(workflow).toContain("firestore:rules,firestore:indexes,hosting");
  });
});

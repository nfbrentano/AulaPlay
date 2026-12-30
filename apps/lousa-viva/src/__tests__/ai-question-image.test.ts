// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GameQuestionSchema } from "@lousa-viva/contracts/schemas";

const usageMocks = vi.hoisted(() => ({
  recorded: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/ai-usage-firestore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai-usage-firestore")>();
  return {
    ...actual,
    recordAiUsageWithRetry: vi.fn(async (input: Record<string, unknown>) => {
      usageMocks.recorded.push(input);
      return true;
    }),
  };
});

import {
  AiImageGenerationError,
  MAX_RASTER_IMAGES_PER_DECK,
  MAX_SVG_BYTES,
  checkRasterDeckQuota,
  compressRasterImageToWebp,
  generateQuestionDiagramSvg,
  generateQuestionRasterImage,
  isPaidTierOrQuotaError,
  resolveRasterAccess,
  sanitizeGeneratedSvg,
} from "@/lib/ai-question-image";
import {
  aggregateMonthlyAiUsage,
  buildMonthlyUsageCsv,
  type AiUsageRecord,
} from "@/lib/ai-usage-firestore";
import { ingestPlainTextClient } from "@/lib/client-ingest";
import { DEFAULT_RASTER_OUTPUT_TOKENS } from "@/lib/ai-providers";

function makeTinyBase64Webp(bytes: number): string {
  const raw = "A".repeat(bytes);
  const b64 = Buffer.from(raw, "utf8").toString("base64");
  return `data:image/webp;base64,${b64}`;
}

describe("Geração sob demanda de imagens com IA nas perguntas", () => {
  beforeEach(() => {
    usageMocks.recorded.length = 0;
    vi.clearAllMocks();
  });

  it("CT01: gera Diagrama SVG didático com imageAlt e sanitiza tags/atributos perigosos", async () => {
    const malicious = `<svg viewBox="0 0 480 320" onload="alert(1)">
      <script>alert('xss')</script>
      <foreignObject width="100" height="100"><body/></foreignObject>
      <image href="https://evil.example/x.png" width="50" height="50"/>
      <a href="javascript:alert(1)"><rect x="10" y="10" width="80" height="80" fill="#38bdf8" onclick="evil()"/></a>
      <circle cx="150" cy="120" r="45" fill="url(https://evil.example/g)" stroke="#0f172a" stroke-width="2"/>
      <rect x="200" y="60" width="120" height="80" fill="#fef08a" stroke="#0f172a"/>
      <text x="260" y="105" text-anchor="middle" font-size="16">3/8</text>
    </svg>`;

    const sanitized = sanitizeGeneratedSvg(malicious);
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.byteLength).toBeLessThanOrEqual(MAX_SVG_BYTES);
      expect(sanitized.dataUrl.startsWith("data:image/svg+xml;utf8,")).toBe(true);
      expect(sanitized.svg).not.toMatch(/<script/i);
      expect(sanitized.svg).not.toMatch(/<foreignObject/i);
      expect(sanitized.svg).not.toMatch(/<image/i);
      expect(sanitized.svg).not.toMatch(/<a\b/i);
      expect(sanitized.svg).not.toMatch(/onload=/i);
      expect(sanitized.svg).not.toMatch(/onclick=/i);
      expect(sanitized.svg).not.toMatch(/javascript:/i);
      expect(sanitized.svg).not.toContain("evil.example");
      expect(sanitized.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    }

    // Reject oversized SVG (> 12 KB)
    const huge = `<svg viewBox="0 0 100 100">${`<rect x="0" y="0" width="10" height="10" fill="#000"/>`.repeat(400)}</svg>`;
    expect(sanitizeGeneratedSvg(huge).ok).toBe(false);

    // End-to-end generation call with mocked fetch
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      svg: malicious,
                      imageAlt: "Diagrama mostrando círculo dividido e retângulo de apoio à fração.",
                    }),
                  },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 340,
            candidatesTokenCount: 920,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await generateQuestionDiagramSvg({
      questionPrompt: "Qual fração representa a parte pintada da pizza?",
      hint: "pizza dividida em 8 fatias",
      grade: "5º ano",
      language: "pt",
      aiKey: {
        apiKey: "AIzaFakeKey1234567890",
        model: "gemini-3.5-flash-lite",
        provider: "gemini",
        keyId: "k_free",
        scopeType: "all_teachers",
      },
      teacherUid: "teacher_1",
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.mode).toBe("svg");
    expect(res.imageUrl.startsWith("data:image/svg+xml;utf8,")).toBe(true);
    expect(res.imageAlt.length).toBeGreaterThanOrEqual(10);
    expect(res.imageUrl).not.toMatch(/script|onload|foreignObject/i);
    expect(usageMocks.recorded).toHaveLength(1);
    expect(usageMocks.recorded[0]?.usageType).toBe("generate_diagram_svg");
    expect(usageMocks.recorded[0]?.outputTokens).toBe(920);

    // Contracts accept imageAlt on GameQuestionSchema
    const parsedQ = GameQuestionSchema.safeParse({
      id: "q1",
      type: "multiple_choice",
      prompt: "Qual fração?",
      imageUrl: res.imageUrl,
      imageAlt: res.imageAlt,
      options: [
        { id: "A", text: "1/8" },
        { id: "B", text: "3/8" },
      ],
      correctOptionId: "B",
      timeLimitSeconds: 30,
      points: 1000,
      confidence: "high",
    });
    expect(parsedQ.success).toBe(true);
  });

  it("CT02: gera ilustração raster, comprime WebP <= 15 KB e bloqueia a 7ª imagem raster no baralho", async () => {
    const compressed = await compressRasterImageToWebp(
      "data:image/png;base64,AAAA",
      {
        renderWebpDataUrl: ({ quality }) =>
          makeTinyBase64Webp(quality > 0.5 ? 18_000 : 8_000),
      },
    );
    expect(compressed.byteLength).toBeLessThanOrEqual(15 * 1024);
    expect(compressed.dataUrl.startsWith("data:image/webp;base64,")).toBe(true);

    const raw1k = Buffer.from("X".repeat(20_000), "utf8").toString("base64");
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "image",
                  mime_type: "image/png",
                  data: raw1k,
                },
              ],
            },
          ],
          usage: {
            total_input_tokens: 150,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const sixRasterQuestions = Array.from(
      { length: MAX_RASTER_IMAGES_PER_DECK },
      (_, i) => ({
        id: `q${i + 1}`,
        imageUrl: makeTinyBase64Webp(5_000),
      }),
    );

    // 7th raster image is blocked before calling fetch
    const quota = checkRasterDeckQuota(
      [...sixRasterQuestions, { id: "q7" }],
      "q7",
    );
    expect(quota.allowed).toBe(false);
    expect(quota.reason).toBe("max_raster_count");

    await expect(
      generateQuestionRasterImage({
        questionPrompt: "Ilustre o ciclo da água",
        grade: "4º ano",
        aiKey: {
          apiKey: "AIzaFakePaidKey123456",
          model: "gemini-3.5-flash-lite",
          provider: "gemini",
          keyId: "k_school",
          scopeType: "school",
          schoolId: "s1",
        },
        teacherUid: "teacher_1",
        schoolAllowAiRasterImages: true,
        deckQuestions: [...sixRasterQuestions, { id: "q7" }],
        targetQuestionId: "q7",
        fetchImpl: mockFetch as unknown as typeof fetch,
        compressOptions: {
          renderWebpDataUrl: () => makeTinyBase64Webp(6_000),
        },
      }),
    ).rejects.toMatchObject({ code: "deck_raster_limit" });
    expect(mockFetch).not.toHaveBeenCalled();

    // Replacing one of the 6 existing images is allowed and defaults outputTokens to 1120
    const replaced = await generateQuestionRasterImage({
      questionPrompt: "Ilustre o ciclo da água",
      hint: "sol aquecendo o oceano formando nuvens",
      grade: "4º ano",
      aiKey: {
        apiKey: "AIzaFakePaidKey123456",
        model: "gemini-3.5-flash-lite",
        provider: "gemini",
        keyId: "k_school",
        scopeType: "school",
        schoolId: "s1",
      },
      teacherUid: "teacher_1",
      schoolAllowAiRasterImages: true,
      deckQuestions: sixRasterQuestions,
      targetQuestionId: "q6",
      fetchImpl: mockFetch as unknown as typeof fetch,
      compressOptions: {
        renderWebpDataUrl: () => makeTinyBase64Webp(6_000),
      },
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(replaced.mode).toBe("raster");
    expect(replaced.byteLength).toBeLessThanOrEqual(15 * 1024);
    expect(replaced.outputTokens).toBe(DEFAULT_RASTER_OUTPUT_TOKENS);
    expect(replaced.imageAlt).toContain("sol aquecendo");
    expect(usageMocks.recorded).toHaveLength(1);
    expect(usageMocks.recorded[0]?.usageType).toBe("generate_image_raster");
    expect(usageMocks.recorded[0]?.outputTokens).toBe(1120);
  });

  it("CT03: aplica governança D01/D02 (escola desligada, pessoal liberada, geral bloqueada) e sinaliza erro 403/429 para fallback SVG", async () => {
    expect(
      resolveRasterAccess({
        provider: "gemini",
        scopeType: "school",
        schoolAllowAiRasterImages: false,
      }),
    ).toMatchObject({ allowed: false, reason: "school_disabled" });

    expect(
      resolveRasterAccess({
        provider: "gemini",
        scopeType: "school",
        schoolAllowAiRasterImages: true,
        schoolAiRasterModel: "gemini-nano-banana-2.1",
      }),
    ).toMatchObject({
      allowed: true,
      reason: "ok",
      model: "gemini-nano-banana-2.1",
    });

    expect(
      resolveRasterAccess({
        provider: "gemini",
        scopeType: "teacher",
      }),
    ).toMatchObject({
      allowed: true,
      reason: "ok",
      model: "gemini-3.1-flash-lite-image",
    });

    expect(
      resolveRasterAccess({
        provider: "gemini",
        scopeType: "all_teachers",
      }),
    ).toMatchObject({ allowed: false, reason: "general_key_disabled" });

    expect(isPaidTierOrQuotaError(403, "Free Tier not available")).toBe(true);
    expect(isPaidTierOrQuotaError(429, "Quota exceeded")).toBe(true);

    const mock403 = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            status: "PERMISSION_DENIED",
            message: "Free Tier is not available for gemini-3.1-flash-lite-image",
          },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );

    try {
      await generateQuestionRasterImage({
        questionPrompt: "Ilustre a fotossíntese",
        aiKey: {
          apiKey: "AIzaFreeTierKey123456",
          model: "gemini-3.5-flash-lite",
          provider: "gemini",
          keyId: "k_personal",
          scopeType: "teacher",
        },
        deckQuestions: [{ id: "q1" }],
        targetQuestionId: "q1",
        fetchImpl: mock403 as unknown as typeof fetch,
      });
      expect.fail("Should throw AiImageGenerationError");
    } catch (err) {
      expect(err).toBeInstanceOf(AiImageGenerationError);
      expect((err as AiImageGenerationError).code).toBe("free_tier_or_quota");
    }
  });

  it("CT04: discrimina generate_diagram_svg e generate_image_raster no painel/CSV e faz 0 chamadas de imagem na ingestão padrão", async () => {
    const records: AiUsageRecord[] = [
      {
        usageId: "u1",
        month: "2026-12",
        schoolId: "s1",
        scopeType: "school",
        teacherUid: "t1",
        keyId: "k1",
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        usageType: "generate_diagram_svg",
        uses: 1,
        inputTokens: 350,
        outputTokens: 1000,
        createdAtIso: "2026-12-30T10:00:00.000Z",
      },
      {
        usageId: "u2",
        month: "2026-12",
        schoolId: "s1",
        scopeType: "school",
        teacherUid: "t1",
        keyId: "k1",
        provider: "gemini",
        model: "gemini-3.1-flash-lite-image",
        usageType: "generate_image_raster",
        uses: 1,
        inputTokens: 150,
        outputTokens: 1120,
        createdAtIso: "2026-12-30T10:05:00.000Z",
      },
      {
        usageId: "u3",
        month: "2026-12",
        schoolId: "s1",
        scopeType: "school",
        teacherUid: "t1",
        keyId: "k1",
        provider: "gemini",
        model: "gemini-3.1-flash-lite-image",
        usageType: "generate_image_raster",
        uses: 1,
        inputTokens: 150,
        outputTokens: 1120,
        createdAtIso: "2026-12-30T10:06:00.000Z",
      },
    ];

    const summary = aggregateMonthlyAiUsage(
      "2026-12",
      records,
      [
        {
          schoolId: "s1",
          name: "Escola Teste",
          active: true,
          monthlyAiLimitUses: null,
          allowAiRasterImages: true,
          monthlyAiImageLimit: 2,
        },
      ],
      [{ uid: "t1", displayName: "Prof. Bia", email: "bia@escola.test" }],
    );

    expect(summary.imageTotals).toEqual({
      diagramUses: 1,
      imageUses: 2,
      imageOutputTokens: 2240,
    });
    expect(summary.imageAlerts).toHaveLength(1);
    expect(summary.imageAlerts[0]?.imageAlertLevel).toBe("limit_100");

    const csv = buildMonthlyUsageCsv(summary, {
      headers: {
        month: "Mês",
        group: "Escola / Origem",
        teacher: "Professor",
        email: "E-mail",
        keyOrigin: "Tipo de chave",
        uses: "Usos",
        inputTokens: "Tokens entrada",
        outputTokens: "Tokens saída",
        totalTokens: "Tokens totais",
        diagramsSvg: "Diagramas SVG",
        imagesRaster: "Ilustrações IA",
        imageOutputTokens: "Tokens de saída (imagem)",
      },
      outsideSchoolsLabel: "Fora das escolas",
      originSchool: "Chave da escola",
      originTeacher: "Chave do professor",
      originGeneral: "Chave geral",
    });

    expect(csv).toContain('"Diagramas SVG","Ilustrações IA","Tokens de saída (imagem)"');
    expect(csv).toContain('"1","2","2240"');

    // Standard text ingest never triggers image generation endpoint
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await ingestPlainTextClient(
      "1) Qual é a capital do Brasil?\nA) São Paulo\nB) Brasília\nC) Recife\nD) Salvador\nGabarito: B",
      { titleOverride: "Capitais" },
    );
    expect(
      fetchSpy.mock.calls.some(([url]) => String(url).includes("/interactions")),
    ).toBe(false);
    fetchSpy.mockRestore();
  });
});

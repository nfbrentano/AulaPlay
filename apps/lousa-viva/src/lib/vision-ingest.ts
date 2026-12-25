import { z } from "zod";
import {
  MAX_MULTIMODAL_IMAGES,
  SUPPORTED_IMAGE_MIME_TYPES,
  type MultimodalImageInput,
  type SupportedImageMimeType,
} from "@lousa-viva/quiz-extractor";
import {
  requireTeacherAuth,
  type TeacherAuthGuardDeps,
} from "./firebase-auth-server";
import {
  HttpStatusError,
  ingestCanonicalPayload,
  parseOptionalTargetCount,
  readJsonBodyWithByteLimit,
  toErrorResponse,
  type IngestDependencies,
} from "./ingest-service";
import { getMultimodalSlideExtractor } from "./quiz-extractor";
import { parseQuestionStyle } from "@lousa-viva/quiz-extractor";
import { gradeCalibration, parseGradeLevel } from "./grade-levels";
import {
  checkIngestRateLimit,
  rateLimitErrorResponse,
} from "./rate-limit";
import { getSessionStore } from "./session-store";

export const MAX_VISION_PAYLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_SINGLE_VISION_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB decoded per image
const DATA_URL_PATTERN = /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;
const SUPPORTED_MIME_SET = new Set<string>(SUPPORTED_IMAGE_MIME_TYPES);

function matchesImageMagicBytes(
  buffer: Buffer,
  mimeType: SupportedImageMimeType,
): boolean {
  if (buffer.byteLength < 8) {
    return false;
  }
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      buffer.byteLength >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

const VisionImageEntrySchema = z.object({
  dataUrl: z.string().min(10).optional(),
  dataBase64: z.string().min(10).optional(),
  mimeType: z.string().optional(),
});

const VisionIngestRequestSchema = z.object({
  title: z.string().trim().optional(),
  returnUrl: z.string().trim().optional(),
  targetCount: z.union([z.number(), z.string()]).optional(),
  grade: z.string().max(80).optional(),
  questionStyle: z.string().max(20).optional(),
  images: z
    .array(VisionImageEntrySchema)
    .min(1, "Envie ao menos 1 imagem de slide.")
    .max(
      MAX_MULTIMODAL_IMAGES,
      `Máximo de ${MAX_MULTIMODAL_IMAGES} imagens por envio.`,
    ),
});

function parseImageEntry(
  entry: z.infer<typeof VisionImageEntrySchema>,
): MultimodalImageInput {
  let mime = entry.mimeType?.trim().toLowerCase();
  let base64 = entry.dataBase64?.replace(/\s+/g, "");

  if (entry.dataUrl) {
    const match = entry.dataUrl.trim().match(DATA_URL_PATTERN);
    if (!match) {
      throw new HttpStatusError(
        400,
        "INVALID_IMAGE",
        "Imagem enviada não é uma URL base64 válida.",
      );
    }
    mime = match[1]!.toLowerCase();
    base64 = match[2]!;
  }

  if (!mime || !SUPPORTED_MIME_SET.has(mime)) {
    throw new HttpStatusError(
      400,
      "UNSUPPORTED_IMAGE_TYPE",
      "Formato de imagem não suportado. Use JPEG, PNG ou WebP.",
    );
  }

  if (!base64 || !BASE64_PATTERN.test(base64)) {
    throw new HttpStatusError(
      400,
      "INVALID_IMAGE",
      "Dados base64 da imagem inválidos.",
    );
  }

  const decoded = Buffer.from(base64, "base64");
  if (decoded.byteLength > MAX_SINGLE_VISION_IMAGE_BYTES) {
    throw new HttpStatusError(
      413,
      "IMAGE_TOO_LARGE",
      "Uma das imagens enviadas excede o limite de 5 MB.",
    );
  }

  const typedMime = mime as SupportedImageMimeType;
  if (!matchesImageMagicBytes(decoded, typedMime)) {
    throw new HttpStatusError(
      400,
      "INVALID_IMAGE",
      "Os bytes da imagem não correspondem ao formato declarado (JPEG, PNG ou WebP).",
    );
  }

  return {
    dataBase64: base64,
    mimeType: typedMime,
  };
}

export interface VisionIngestDependencies
  extends IngestDependencies,
    TeacherAuthGuardDeps {
  multimodalExtractor?: {
    hasApiKey: () => boolean;
    extract: ReturnType<typeof getMultimodalSlideExtractor>["extract"];
  };
}

export function createVisionIngestHandler(deps: VisionIngestDependencies = {}) {
  return async function handleVisionIngest(request: Request): Promise<Response> {
    try {
      const auth = await requireTeacherAuth(request, deps);
      if (!auth.ok) {
        return auth.response;
      }

      const store = deps.sessionStore ?? getSessionStore();
      const rate = await checkIngestRateLimit(request, store);
      if (!rate.allowed) {
        return rateLimitErrorResponse(rate.retryAfterSeconds);
      }

      const rawJson = await readJsonBodyWithByteLimit(
        request,
        MAX_VISION_PAYLOAD_BYTES,
      );
      const parsedBody = VisionIngestRequestSchema.safeParse(rawJson);
      if (!parsedBody.success) {
        const message =
          parsedBody.error.issues[0]?.message ??
          "Envie entre 1 e 15 capturas válidas de slides.";
        throw new HttpStatusError(400, "INVALID_PAYLOAD", message);
      }

      const normalizedImages = parsedBody.data.images.map(parseImageEntry);
      const extractor = deps.multimodalExtractor ?? getMultimodalSlideExtractor();
      if (!extractor.hasApiKey()) {
        throw new HttpStatusError(
          503,
          "AI_EXTRACTION_UNAVAILABLE",
          "A chave GEMINI_API_KEY não está configurada em apps/lousa-viva/.env.local para interpretar capturas visuais de slides.",
        );
      }

      const resolvedTargetCount = parseOptionalTargetCount(
        parsedBody.data.targetCount,
      );
      const grade = parseGradeLevel(parsedBody.data.grade);
      const parsedStyle = parseQuestionStyle(parsedBody.data.questionStyle);
      const style = parsedStyle === "multiple_choice" ? undefined : parsedStyle;
      const extraction = await extractor.extract({
        ...(grade ? { grade: gradeCalibration(grade, style) } : {}),
        ...(style ? { questionStyle: style } : {}),
        kind: "images",
        title: parsedBody.data.title,
        returnUrl: parsedBody.data.returnUrl,
        images: normalizedImages,
        ...(resolvedTargetCount !== undefined
          ? { targetCount: resolvedTargetCount }
          : {}),
      });

      const result = await ingestCanonicalPayload(extraction.payload, {
        ...deps,
        sessionStore: store,
        ...(grade ? { grade: grade.value } : {}),
        ...(style ? { questionStyle: style } : {}),
        ...(resolvedTargetCount !== undefined
          ? { targetCount: resolvedTargetCount }
          : {}),
        ...(extraction.preGeneratedQuestions.length > 0
          ? { preGeneratedQuestions: extraction.preGeneratedQuestions }
          : {}),
      });

      return Response.json(
        {
          sessionId: result.sessionId,
          gameDeck: result.gameDeck,
          ...(result.warning ? { warning: result.warning } : {}),
        },
        {
          status: 201,
          headers: {
            "Set-Cookie": result.setCookieHeader,
          },
        },
      );
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "httpStatus" in error &&
        "code" in error &&
        "message" in error
      ) {
        const qe = error as { httpStatus: number; code: string; message: string };
        return Response.json(
          { error: qe.code, message: qe.message },
          { status: qe.httpStatus },
        );
      }
      return toErrorResponse(error);
    }
  };
}

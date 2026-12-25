import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  CanonicalLessonPayloadSchema,
  DEFAULT_SESSION_TTL_SECONDS,
  GameSessionSchema,
  formatZodErrors,
  sanitizeCanonicalLessonPayload,
  type CanonicalLessonPayload,
  type GameDeck,
  type GameQuestion,
  type GameSession,
  type SessionStore,
} from "@lousa-viva/contracts";
import {
  parseQuestionStyle,
  clampAiTargetCount,
  QuizExtractionError,
  type QuizExtractor,
} from "@lousa-viva/quiz-extractor";

export function parseOptionalTargetCount(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }
  const numeric = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(numeric)) {
    return undefined;
  }
  return clampAiTargetCount(numeric);
}
import {
  getAllowedMediaHosts,
  getAllowedStacyOrigins,
  getAllowedWebhookHosts,
} from "./env";
import { getQuizExtractor } from "./quiz-extractor";
import {
  fitOptionsToGrade,
  gradeCalibration,
  gradeNotAdaptedWarning,
  parseGradeLevel,
  type GradeLevel,
} from "./grade-levels";
import { coerceFlexibleLessonInput } from "./mapStacyResponse";
import { getSessionStore } from "./session-store";
import {
  processSlideImageUrl,
  validateCallbackWebhookUrl,
  validateReturnUrl,
} from "./url-safety";

import { HttpStatusError } from "./http-error";
export { HttpStatusError };

export const MAX_JSON_PAYLOAD_BYTES = 512 * 1024; // 512 KB
export const HOST_SECRET_COOKIE_NAME = "lousa_host_secret";

export async function readJsonBodyWithByteLimit(
  request: Request,
  maxBytes: number = MAX_JSON_PAYLOAD_BYTES,
): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new HttpStatusError(
        413,
        "PAYLOAD_TOO_LARGE",
        `O payload excede o limite máximo de ${Math.round(maxBytes / 1024)} KB.`,
      );
    }
  }

  const rawBuffer = new Uint8Array(await request.arrayBuffer());
  if (rawBuffer.byteLength > maxBytes) {
    throw new HttpStatusError(
      413,
      "PAYLOAD_TOO_LARGE",
      `O payload excede o limite máximo de ${Math.round(maxBytes / 1024)} KB.`,
    );
  }

  const rawText = Buffer.from(rawBuffer).toString("utf8");
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    throw new HttpStatusError(
      400,
      "INVALID_JSON",
      "O corpo da requisição não é um JSON válido.",
    );
  }
}

export interface IngestDependencies {
  sessionStore?: SessionStore;
  quizExtractor?: QuizExtractor;
  preGeneratedQuestions?: GameQuestion[];
  targetCount?: number;
  /** Year picked by the teacher; wins over the grade found in the material. */
  grade?: string;
  /** Kind of question to generate; ready-made ones keep theirs. */
  questionStyle?: string;
  allowedMediaHosts?: string[];
  allowedStacyOrigins?: string[];
  allowedWebhookHosts?: string[];
  mediaProxySecret?: string;
  isProd?: boolean;
  now?: () => Date;
}

export interface IngestSuccessResult {
  sessionId: string;
  gameDeck: GameDeck;
  setCookieHeader: string;
  /** Set when a year was picked and no question was generated for it. */
  warning?: string;
}

const AI_QUESTION_ID_PREFIX = "q_ai_";
const STYLE_NOT_APPLIED_WARNING =
  "O tipo de pergunta escolhido não foi aplicado: nenhuma pergunta foi gerada por IA.";

/** Time follows the year for every question; option count only for AI ones. */
function calibrateQuestion(question: GameQuestion, grade: GradeLevel): GameQuestion {
  const timed = { ...question, timeLimitSeconds: grade.seconds };
  if (!question.id.startsWith(AI_QUESTION_ID_PREFIX)) {
    return timed;
  }
  const correctIndex = question.options.findIndex(
    (option) => option.id === question.correctOptionId,
  );
  const fitted = fitOptionsToGrade(
    question.options.map((option) => option.text),
    correctIndex,
    grade,
  );
  if (fitted.options.length === question.options.length) {
    return timed;
  }
  const options = fitted.options.map((text, index) => ({
    id: question.options[index]!.id,
    text,
  }));
  return { ...timed, options, correctOptionId: options[fitted.correctIndex]!.id };
}

export async function ingestCanonicalPayload(
  rawInput: unknown,
  deps: IngestDependencies = {},
): Promise<IngestSuccessResult> {
  const directParse = CanonicalLessonPayloadSchema.safeParse(rawInput);
  const parsed = directParse.success
    ? directParse
    : CanonicalLessonPayloadSchema.safeParse(coerceFlexibleLessonInput(rawInput));
  if (!parsed.success) {
    throw new HttpStatusError(
      400,
      "INVALID_PAYLOAD",
      "Payload de aula inválido.",
      formatZodErrors(parsed.error),
    );
  }

  const isProd = deps.isProd ?? process.env.NODE_ENV === "production";
  const allowedMediaHosts = deps.allowedMediaHosts ?? getAllowedMediaHosts();
  const allowedStacyOrigins =
    deps.allowedStacyOrigins ?? getAllowedStacyOrigins();
  const allowedWebhookHosts =
    deps.allowedWebhookHosts ?? getAllowedWebhookHosts();
  const mediaSecret =
    deps.mediaProxySecret ?? process.env.MEDIA_PROXY_SECRET?.trim();

  const sanitized = sanitizeCanonicalLessonPayload(parsed.data);

  const safeReturnUrl = validateReturnUrl(
    sanitized.returnUrl,
    allowedStacyOrigins,
    !isProd,
  );

  const safeWebhook =
    sanitized.callbackWebhook &&
    validateCallbackWebhookUrl(
      sanitized.callbackWebhook.url,
      allowedWebhookHosts,
      !isProd,
    )
      ? sanitized.callbackWebhook
      : undefined;

  const preparedPayload: CanonicalLessonPayload = {
    ...sanitized,
    slides: sanitized.slides.map((slide) => {
      const processedImage = processSlideImageUrl(
        slide.imageUrl,
        allowedMediaHosts,
        mediaSecret,
      );
      const { imageUrl: _ignored, ...rest } = slide;
      void _ignored;
      return processedImage
        ? { ...rest, imageUrl: processedImage }
        : rest;
    }),
    ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
    ...(safeWebhook ? { callbackWebhook: safeWebhook } : {}),
  };
  if (!safeReturnUrl) {
    delete preparedPayload.returnUrl;
  }
  if (!safeWebhook) {
    delete preparedPayload.callbackWebhook;
  }

  const grade = parseGradeLevel(deps.grade);
  if (grade) {
    preparedPayload.lesson = { ...preparedPayload.lesson, grade: grade.value };
  }

  const resolvedTargetCount = parseOptionalTargetCount(deps.targetCount);
  const parsedStyle = parseQuestionStyle(deps.questionStyle);
  const style = parsedStyle === "multiple_choice" ? undefined : parsedStyle;
  const extractor = deps.quizExtractor ?? getQuizExtractor();
  let gameDeck: GameDeck;
  try {
    gameDeck =
      deps.preGeneratedQuestions &&
      deps.preGeneratedQuestions.length > 0 &&
      typeof extractor.createDeck === "function"
        ? extractor.createDeck(
            preparedPayload,
            "ai_generated",
            deps.preGeneratedQuestions,
          )
        : await extractor.extract(preparedPayload, {
            ...(resolvedTargetCount !== undefined
              ? { targetCount: resolvedTargetCount }
              : {}),
            ...(grade ? { grade: gradeCalibration(grade, style) } : {}),
            ...(style ? { questionStyle: style } : {}),
          });
  } catch (error) {
    if (isQuizExtractionError(error)) {
      const missingGeminiKey =
        error.code === "AI_EXTRACTION_UNAVAILABLE" &&
        !process.env.GEMINI_API_KEY?.trim();
      const message = missingGeminiKey
        ? "Esta aula não possui questões objetivas prontas nos slides e a chave GEMINI_API_KEY não está configurada em apps/lousa-viva/.env.local para gerar perguntas automaticamente via IA."
        : error.message;
      throw new HttpStatusError(error.httpStatus, error.code, message);
    }
    throw error;
  }

  if (grade) {
    gameDeck = {
      ...gameDeck,
      questions: gameDeck.questions.map((q) => calibrateQuestion(q, grade)),
    };
  }
  const generatedByAi = gameDeck.questions.some((q) =>
    q.id.startsWith(AI_QUESTION_ID_PREFIX),
  );
  const warning = generatedByAi
    ? undefined
    : [
        grade ? gradeNotAdaptedWarning(grade) : "",
        style ? STYLE_NOT_APPLIED_WARNING : "",
      ]
        .filter(Boolean)
        .join(" ") || undefined;

  const store = deps.sessionStore ?? getSessionStore();
  const nowDate = (deps.now ?? (() => new Date()))();
  const expiresDate = new Date(
    nowDate.getTime() + DEFAULT_SESSION_TTL_SECONDS * 1000,
  );

  const sessionId = `sess_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const hostSecret = randomBytes(24).toString("base64url");
  const hostSecretHash = createHash("sha256").update(hostSecret).digest("hex");

  const session: GameSession = GameSessionSchema.parse({
    sessionId,
    hostSecretHash,
    gameDeck,
    source: preparedPayload.source,
    ...(safeReturnUrl ? { returnUrl: safeReturnUrl } : {}),
    ...(safeWebhook ? { callbackWebhook: safeWebhook } : {}),
    createdAt: nowDate.toISOString(),
    expiresAt: expiresDate.toISOString(),
  });

  await store.set(`session:${sessionId}`, session, DEFAULT_SESSION_TTL_SECONDS);
  await store.set(
    `deck:${gameDeck.deckId}`,
    gameDeck,
    DEFAULT_SESSION_TTL_SECONDS,
  );

  const cookieParts = [
    `${HOST_SECRET_COOKIE_NAME}=${hostSecret}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${DEFAULT_SESSION_TTL_SECONDS}`,
  ];
  if (isProd) {
    cookieParts.push("Secure");
  }

  return {
    sessionId,
    gameDeck,
    setCookieHeader: cookieParts.join("; "),
    ...(warning ? { warning } : {}),
  };
}

function isQuizExtractionError(
  error: unknown,
): error is { code: string; httpStatus: number; message: string } {
  if (error instanceof QuizExtractionError) {
    return true;
  }
  if (!(error instanceof Error) || error.name !== "QuizExtractionError") {
    return false;
  }
  const candidate = error as Partial<QuizExtractionError>;
  return (
    typeof candidate.httpStatus === "number" &&
    typeof candidate.code === "string"
  );
}

function isHttpStatusError(
  error: unknown,
): error is { status: number; code: string; message: string; details?: unknown } {
  if (error instanceof HttpStatusError) {
    return true;
  }
  if (!(error instanceof Error) || error.name !== "HttpStatusError") {
    return false;
  }
  const candidate = error as Partial<HttpStatusError>;
  return (
    typeof candidate.status === "number" &&
    typeof candidate.code === "string"
  );
}

export function toErrorResponse(error: unknown): Response {
  if (isHttpStatusError(error)) {
    return Response.json(
      {
        error: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
      { status: error.status },
    );
  }

  console.error("[lousa-viva] Unhandled API error:", error);
  return Response.json(
    {
      error: "INTERNAL_ERROR",
      message: "Erro interno ao processar a aula.",
    },
    { status: 500 },
  );
}

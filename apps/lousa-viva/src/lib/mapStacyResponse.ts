import {
  CanonicalLessonPayloadSchema,
  CanonicalLessonSourceSchema,
  type CanonicalLessonPayload,
  type CanonicalLessonSource,
  type CanonicalSlide,
} from "@lousa-viva/contracts";
import { HttpStatusError } from "./ingest-service";

interface FlexibleRawSlide {
  index?: number;
  order?: number;
  position?: number;
  id?: string | number;
  kind?: CanonicalSlide["kind"];
  title?: string;
  bodyText?: string;
  content?: string;
  html?: string;
  text?: string;
  bulletPoints?: string[];
  imageUrl?: string;
  image?: string;
  imageAlt?: string;
  structuredQuiz?: CanonicalSlide["structuredQuiz"];
}

interface FlexibleLessonContainer {
  schemaVersion?: unknown;
  source?: unknown;
  id?: string | number;
  title?: string;
  subject?: string;
  grade?: string;
  bnccCodes?: string[];
  authorName?: string;
  lesson?: {
    id?: string | number;
    title?: string;
    subject?: string;
    grade?: string;
    bnccCodes?: string[];
    authorName?: string;
  };
  slides?: unknown;
  returnUrl?: string;
  callbackWebhook?: CanonicalLessonPayload["callbackWebhook"];
}

function coerceId(value: string | number | undefined): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  return undefined;
}

/**
 * Coerces common real-world E-Stacy shapes (numeric IDs, 0-based or missing slide
 * indexes, `html`/`content` Froala fields, flat or nested `lesson` metadata)
 * into a candidate for `CanonicalLessonPayloadSchema` validation without masking
 * genuinely invalid payloads (such as unsupported `schemaVersion` or empty `slides`).
 */
export function coerceFlexibleLessonInput(
  rawInput: unknown,
  defaultSource: CanonicalLessonSource = "stacy_postmessage",
  fallbackReturnUrl?: string,
): unknown {
  if (!rawInput || typeof rawInput !== "object") {
    return rawInput;
  }

  const obj = rawInput as FlexibleLessonContainer;
  if (obj.schemaVersion !== undefined && obj.schemaVersion !== "1.0") {
    return rawInput;
  }
  if (!Array.isArray(obj.slides) || obj.slides.length === 0) {
    return rawInput;
  }

  const rawLesson = obj.lesson && typeof obj.lesson === "object" ? obj.lesson : obj;
  const coercedLessonId = coerceId(rawLesson.id);
  const rawTitle = typeof rawLesson.title === "string" ? rawLesson.title.trim() : "";
  if (!coercedLessonId || !rawTitle) {
    return rawInput;
  }

  const parsedSource = CanonicalLessonSourceSchema.safeParse(obj.source);
  const resolvedSource: CanonicalLessonSource = parsedSource.success
    ? parsedSource.data
    : defaultSource;

  const rawSlides = obj.slides as FlexibleRawSlide[];
  const isZeroBased =
    rawSlides.length > 0 &&
    (rawSlides[0]?.index === 0 ||
      rawSlides[0]?.order === 0 ||
      rawSlides[0]?.position === 0);

  const normalizedSlides = rawSlides.map((slide, idx) => {
    if (!slide || typeof slide !== "object") {
      return slide;
    }
    const rawIdx = slide.index ?? slide.order ?? slide.position;
    const resolvedIndex =
      typeof rawIdx === "number" && Number.isInteger(rawIdx)
        ? isZeroBased
          ? rawIdx + 1
          : rawIdx >= 1
            ? rawIdx
            : idx + 1
        : idx + 1;

    const coercedSlideId = coerceId(slide.id);
    const resolvedBody =
      slide.bodyText ?? slide.content ?? slide.html ?? slide.text;
    const resolvedImage = slide.imageUrl ?? slide.image;

    return {
      index: resolvedIndex,
      ...(coercedSlideId ? { id: coercedSlideId } : {}),
      ...(slide.kind ? { kind: slide.kind } : {}),
      ...(typeof slide.title === "string" ? { title: slide.title } : {}),
      ...(typeof resolvedBody === "string" ? { bodyText: resolvedBody } : {}),
      ...(Array.isArray(slide.bulletPoints)
        ? { bulletPoints: slide.bulletPoints }
        : {}),
      ...(typeof resolvedImage === "string" && resolvedImage.trim()
        ? { imageUrl: resolvedImage.trim() }
        : {}),
      ...(typeof slide.imageAlt === "string" ? { imageAlt: slide.imageAlt } : {}),
      ...(slide.structuredQuiz ? { structuredQuiz: slide.structuredQuiz } : {}),
    };
  });

  const resolvedReturnUrl = obj.returnUrl ?? fallbackReturnUrl;

  return {
    schemaVersion: "1.0",
    source: resolvedSource,
    lesson: {
      id: coercedLessonId,
      title: rawTitle,
      ...(rawLesson.subject ? { subject: rawLesson.subject } : {}),
      ...(rawLesson.grade ? { grade: rawLesson.grade } : {}),
      ...(Array.isArray(rawLesson.bnccCodes)
        ? { bnccCodes: rawLesson.bnccCodes }
        : {}),
      language: "pt-BR",
      ...(rawLesson.authorName ? { authorName: rawLesson.authorName } : {}),
    },
    slides: normalizedSlides,
    ...(resolvedReturnUrl ? { returnUrl: resolvedReturnUrl } : {}),
    ...(obj.callbackWebhook ? { callbackWebhook: obj.callbackWebhook } : {}),
  };
}

/**
 * Normalizes the payload returned by the E-Stacy Read-Only API into
 * CanonicalLessonPayload v1.0. Supports both canonical and native E-Stacy shapes.
 */
export function mapStacyResponse(
  rawResponse: unknown,
  fallbackReturnUrl?: string,
): CanonicalLessonPayload {
  const canonicalCheck = CanonicalLessonPayloadSchema.safeParse(rawResponse);
  if (canonicalCheck.success) {
    return {
      ...canonicalCheck.data,
      source: "stacy_api",
      ...(fallbackReturnUrl && !canonicalCheck.data.returnUrl
        ? { returnUrl: fallbackReturnUrl }
        : {}),
    };
  }

  if (
    !rawResponse ||
    typeof rawResponse !== "object" ||
    !("slides" in rawResponse) ||
    !Array.isArray((rawResponse as { slides: unknown }).slides)
  ) {
    throw new HttpStatusError(
      502,
      "INVALID_STACY_RESPONSE",
      "A resposta da API da E-Stacy não contém slides válidos.",
    );
  }

  const candidate = coerceFlexibleLessonInput(
    rawResponse,
    "stacy_api",
    fallbackReturnUrl,
  );
  const validated = CanonicalLessonPayloadSchema.safeParse(candidate);
  if (!validated.success) {
    throw new HttpStatusError(
      502,
      "INVALID_STACY_RESPONSE",
      "Não foi possível mapear a resposta da API da E-Stacy para o contrato canônico.",
    );
  }

  return validated.data;
}

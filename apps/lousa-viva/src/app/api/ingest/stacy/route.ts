import { z } from "zod";
import { getAllowedStacyOrigins } from "@/lib/env";
import { requireTeacherAuth } from "@/lib/firebase-auth-server";
import {
  HttpStatusError,
  ingestCanonicalPayload,
  readJsonBodyWithByteLimit,
  toErrorResponse,
} from "@/lib/ingest-service";
import { mapStacyResponse } from "@/lib/mapStacyResponse";
import {
  checkIngestRateLimit,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { getSessionStore } from "@/lib/session-store";
import { fetchStacyLesson, validateLessonId } from "@/lib/stacy-api-client";
import { validateReturnUrl } from "@/lib/url-safety";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const StacyIngestBodySchema = z.object({
  lessonId: z.string().min(1),
  token: z.string().min(1),
  returnUrl: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = await requireTeacherAuth(request);
    if (!auth.ok) {
      return auth.response;
    }

    const rate = await checkIngestRateLimit(request, getSessionStore());
    if (!rate.allowed) {
      return rateLimitErrorResponse(rate.retryAfterSeconds);
    }

    const rawBody = await readJsonBodyWithByteLimit(request, 64 * 1024);
    const parsed = StacyIngestBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new HttpStatusError(
        400,
        "INVALID_REQUEST",
        "Informe `lessonId` e `token` válidos para carregar a aula da E-Stacy.",
      );
    }

    const safeLessonId = validateLessonId(parsed.data.lessonId);
    const safeReturnUrl = validateReturnUrl(
      parsed.data.returnUrl,
      getAllowedStacyOrigins(),
    );

    const rawStacyLesson = await fetchStacyLesson(
      safeLessonId,
      parsed.data.token,
    );
    const canonicalPayload = mapStacyResponse(rawStacyLesson, safeReturnUrl);
    const result = await ingestCanonicalPayload(canonicalPayload);

    return Response.json(
      {
        sessionId: result.sessionId,
        gameDeck: result.gameDeck,
      },
      {
        status: 201,
        headers: {
          "Set-Cookie": result.setCookieHeader,
        },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

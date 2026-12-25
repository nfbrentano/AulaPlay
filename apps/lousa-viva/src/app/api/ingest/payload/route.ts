import { requireTeacherAuth } from "@/lib/firebase-auth-server";
import {
  ingestCanonicalPayload,
  parseOptionalTargetCount,
  readJsonBodyWithByteLimit,
  toErrorResponse,
} from "@/lib/ingest-service";
import {
  checkIngestRateLimit,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { getSessionStore } from "@/lib/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

    const url = new URL(request.url);
    const targetCount = parseOptionalTargetCount(
      url.searchParams.get("targetCount"),
    );

    const grade = url.searchParams.get("grade") ?? undefined;
    const questionStyle = url.searchParams.get("questionStyle") ?? undefined;

    const rawBody = await readJsonBodyWithByteLimit(request);
    const result = await ingestCanonicalPayload(rawBody, {
      ...(targetCount !== undefined ? { targetCount } : {}),
      ...(grade ? { grade } : {}),
      ...(questionStyle ? { questionStyle } : {}),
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
    return toErrorResponse(error);
  }
}

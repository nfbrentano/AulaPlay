import {
  ingestCanonicalPayload,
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
    const rate = await checkIngestRateLimit(request, getSessionStore());
    if (!rate.allowed) {
      return rateLimitErrorResponse(rate.retryAfterSeconds);
    }

    const rawBody = await readJsonBodyWithByteLimit(request);
    const result = await ingestCanonicalPayload(rawBody);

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

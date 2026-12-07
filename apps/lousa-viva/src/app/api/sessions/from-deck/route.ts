import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  DEFAULT_SESSION_TTL_SECONDS,
  GameDeckSchema,
  GameSessionSchema,
} from "@lousa-viva/contracts";
import { z } from "zod";
import { requireTeacherAuth } from "@/lib/firebase-auth-server";
import {
  HOST_SECRET_COOKIE_NAME,
  readJsonBodyWithByteLimit,
  toErrorResponse,
} from "@/lib/ingest-service";
import { getSessionStore } from "@/lib/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ReopenDeckSchema = z.object({
  gameDeck: GameDeckSchema,
});

export async function POST(request: Request): Promise<Response> {
  try {
    const auth = await requireTeacherAuth(request);
    if (!auth.ok) {
      return auth.response;
    }

    const rawBody = await readJsonBodyWithByteLimit(request);
    const parsed = ReopenDeckSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        { error: "INVALID_DECK", message: "Baralho salvo inválido." },
        { status: 400 },
      );
    }

    const store = getSessionStore();
    const nowDate = new Date();
    const expiresDate = new Date(
      nowDate.getTime() + DEFAULT_SESSION_TTL_SECONDS * 1000,
    );
    const sessionId = `sess_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const hostSecret = randomBytes(24).toString("base64url");
    const hostSecretHash = createHash("sha256")
      .update(hostSecret)
      .digest("hex");

    const session = GameSessionSchema.parse({
      sessionId,
      hostSecretHash,
      gameDeck: parsed.data.gameDeck,
      source: "manual_import",
      createdAt: nowDate.toISOString(),
      expiresAt: expiresDate.toISOString(),
    });

    await store.set(`session:${sessionId}`, session, DEFAULT_SESSION_TTL_SECONDS);
    await store.set(
      `deck:${parsed.data.gameDeck.deckId}`,
      parsed.data.gameDeck,
      DEFAULT_SESSION_TTL_SECONDS,
    );

    const isProd = process.env.NODE_ENV === "production";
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

    return Response.json(
      {
        sessionId,
        gameDeck: parsed.data.gameDeck,
      },
      {
        status: 201,
        headers: {
          "Set-Cookie": cookieParts.join("; "),
        },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

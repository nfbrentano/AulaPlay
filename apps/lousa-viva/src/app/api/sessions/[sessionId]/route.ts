import {
  toPublicGameSession,
  type GameSession,
} from "@lousa-viva/contracts";
import { getSessionStore } from "@/lib/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ sessionId: string }> },
): Promise<Response> {
  const { sessionId } = await context.params;
  if (!sessionId) {
    return Response.json(
      { error: "INVALID_SESSION", message: "Sessão inválida." },
      { status: 400 },
    );
  }

  const session = await getSessionStore().get<GameSession>(
    `session:${sessionId}`,
  );
  if (!session) {
    return Response.json(
      { error: "SESSION_NOT_FOUND", message: "Sessão não encontrada ou expirada." },
      { status: 404 },
    );
  }

  return Response.json(toPublicGameSession(session), { status: 200 });
}

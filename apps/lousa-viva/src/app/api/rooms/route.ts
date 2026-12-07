import { z } from "zod";
import { requireTeacherAuth } from "@/lib/firebase-auth-server";
import { provisionRealtimeRoom } from "@/lib/room-provisioning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CreateRoomSchema = z.object({
  sessionId: z.string().trim().min(1),
});

export async function POST(request: Request): Promise<Response> {
  const auth = await requireTeacherAuth(request);
  if (!auth.ok) {
    return auth.response;
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json(
      { error: "INVALID_JSON", message: "Corpo JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = CreateRoomSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "INVALID_REQUEST", message: "Informe sessionId válido." },
      { status: 400 },
    );
  }

  const room = await provisionRealtimeRoom(parsed.data.sessionId);
  if (!room) {
    return Response.json(
      { error: "SESSION_NOT_FOUND", message: "Sessão não encontrada." },
      { status: 404 },
    );
  }

  return Response.json(room, { status: 201 });
}

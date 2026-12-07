import { lookupRealtimeRoom } from "@/lib/room-provisioning";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ pin: string }> },
): Promise<Response> {
  const { pin } = await context.params;
  const info = await lookupRealtimeRoom(pin);
  if (!info) {
    return Response.json(
      {
        error: "ROOM_NOT_FOUND",
        message: "Sala não encontrada ou encerrada",
      },
      { status: 404 },
    );
  }

  return Response.json(info, { status: 200 });
}

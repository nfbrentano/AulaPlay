import { handleFinishSessionRequest } from "@/lib/finish-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
): Promise<Response> {
  const { sessionId } = await context.params;
  return handleFinishSessionRequest(request, sessionId);
}

import { handleMediaProxyRequest } from "@/lib/media-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleMediaProxyRequest(request);
}

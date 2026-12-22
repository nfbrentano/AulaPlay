import { createAiProxyHandler } from "@/lib/ai-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createAiProxyHandler();

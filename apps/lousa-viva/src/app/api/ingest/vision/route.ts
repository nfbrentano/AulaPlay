import { createVisionIngestHandler } from "@/lib/vision-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createVisionIngestHandler();

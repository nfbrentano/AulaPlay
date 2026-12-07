import { createDocumentIngestHandler } from "@/lib/document-ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createDocumentIngestHandler();

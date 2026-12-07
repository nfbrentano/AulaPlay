import { z } from "zod";
import {
  MAX_DOCUMENT_UPLOAD_BYTES,
  parseDocumentWithOptionalQuestions,
  parsePlainTextToPayload,
} from "@/lib/document-parser";
import {
  HttpStatusError,
  ingestCanonicalPayload,
  toErrorResponse,
} from "@/lib/ingest-service";
import { getMultimodalSlideExtractor } from "@/lib/quiz-extractor";
import {
  checkIngestRateLimit,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { getSessionStore } from "@/lib/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TextIngestSchema = z.object({
  text: z.string(),
  title: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const rate = await checkIngestRateLimit(request, getSessionStore());
    if (!rate.allowed) {
      return rateLimitErrorResponse(rate.retryAfterSeconds);
    }

    const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
    let payload;
    let preGeneratedQuestions;

    if (contentType.includes("multipart/form-data")) {
      const contentLength = request.headers.get("content-length");
      if (contentLength && Number(contentLength) > MAX_DOCUMENT_UPLOAD_BYTES + 64 * 1024) {
        throw new HttpStatusError(
          413,
          "FILE_TOO_LARGE",
          "O arquivo enviado excede o limite máximo de 15 MB.",
        );
      }

      const formData = await request.formData();
      const fileEntry = formData.get("file");
      const titleField = formData.get("title");
      const titleOverride =
        typeof titleField === "string" ? titleField : undefined;

      if (fileEntry && typeof fileEntry !== "string") {
        const buffer = new Uint8Array(await fileEntry.arrayBuffer());
        const parsedDoc = await parseDocumentWithOptionalQuestions({
          buffer,
          filename: fileEntry.name || "documento.txt",
          titleOverride,
          multimodalPdfExtractor: getMultimodalSlideExtractor(),
        });
        payload = parsedDoc.payload;
        preGeneratedQuestions = parsedDoc.preGeneratedQuestions;
      } else {
        const textField = formData.get("text");
        if (typeof textField === "string") {
          payload = parsePlainTextToPayload(textField, titleOverride);
        } else {
          throw new HttpStatusError(
            400,
            "MISSING_DOCUMENT",
            "Envie um arquivo (.pdf, .pptx, .txt, .json) ou texto da aula.",
          );
        }
      }
    } else if (contentType.includes("application/json")) {
      const rawBuffer = new Uint8Array(await request.arrayBuffer());
      if (rawBuffer.byteLength > MAX_DOCUMENT_UPLOAD_BYTES) {
        throw new HttpStatusError(
          413,
          "FILE_TOO_LARGE",
          "O texto enviado excede o limite máximo permitido.",
        );
      }
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(Buffer.from(rawBuffer).toString("utf8"));
      } catch {
        throw new HttpStatusError(
          400,
          "INVALID_JSON",
          "O corpo da requisição não é um JSON válido.",
        );
      }

      const bodyCheck = TextIngestSchema.safeParse(parsedJson);
      if (!bodyCheck.success) {
        throw new HttpStatusError(
          400,
          "INVALID_REQUEST",
          "Informe o campo `text` com o conteúdo da aula.",
        );
      }

      payload = parsePlainTextToPayload(
        bodyCheck.data.text,
        bodyCheck.data.title,
      );
    } else {
      throw new HttpStatusError(
        400,
        "UNSUPPORTED_CONTENT_TYPE",
        "Use multipart/form-data para arquivos ou application/json para texto.",
      );
    }

    const result = await ingestCanonicalPayload(payload, {
      ...(preGeneratedQuestions ? { preGeneratedQuestions } : {}),
    });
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

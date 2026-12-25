import { z } from "zod";
import {
  MAX_DOCUMENT_UPLOAD_BYTES,
  parseDocumentWithOptionalQuestions,
  parsePlainTextToPayload,
} from "./document-parser";
import {
  requireTeacherAuth,
  type TeacherAuthGuardDeps,
} from "./firebase-auth-server";
import {
  HttpStatusError,
  ingestCanonicalPayload,
  parseOptionalTargetCount,
  toErrorResponse,
  type IngestDependencies,
} from "./ingest-service";
import { getMultimodalSlideExtractor } from "./quiz-extractor";
import { checkIngestRateLimit, rateLimitErrorResponse } from "./rate-limit";
import { getSessionStore } from "./session-store";

const TextIngestSchema = z.object({
  text: z.string(),
  title: z.string().optional(),
  targetCount: z.union([z.number(), z.string()]).optional(),
  grade: z.string().max(80).optional(),
  questionStyle: z.string().max(20).optional(),
});

export interface DocumentIngestDependencies
  extends IngestDependencies,
    TeacherAuthGuardDeps {
  multimodalPdfExtractor?: Pick<
    ReturnType<typeof getMultimodalSlideExtractor>,
    "hasApiKey" | "extract"
  >;
}

export function createDocumentIngestHandler(
  deps: DocumentIngestDependencies = {},
) {
  return async function handleDocumentIngest(
    request: Request,
  ): Promise<Response> {
    try {
      const auth = await requireTeacherAuth(request, deps);
      if (!auth.ok) {
        return auth.response;
      }

      const store = deps.sessionStore ?? getSessionStore();
      const rate = await checkIngestRateLimit(request, store);
      if (!rate.allowed) {
        return rateLimitErrorResponse(rate.retryAfterSeconds);
      }

      const contentType = (
        request.headers.get("content-type") ?? ""
      ).toLowerCase();
      let payload;
      let preGeneratedQuestions;
      let targetCount: number | undefined;
      let grade: string | undefined;
      let questionStyle: string | undefined;

      if (contentType.includes("multipart/form-data")) {
        const contentLength = request.headers.get("content-length");
        if (
          contentLength &&
          Number(contentLength) > MAX_DOCUMENT_UPLOAD_BYTES + 64 * 1024
        ) {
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
        targetCount = parseOptionalTargetCount(formData.get("targetCount"));
        const gradeField = formData.get("grade");
        grade = typeof gradeField === "string" ? gradeField : undefined;
        const styleField = formData.get("questionStyle");
        questionStyle = typeof styleField === "string" ? styleField : undefined;

        if (fileEntry && typeof fileEntry !== "string") {
          const buffer = new Uint8Array(await fileEntry.arrayBuffer());
          const parsedDoc = await parseDocumentWithOptionalQuestions({
            buffer,
            filename: fileEntry.name || "documento.txt",
            titleOverride,
            ...(targetCount !== undefined ? { targetCount } : {}),
            ...(grade ? { grade } : {}),
            ...(questionStyle ? { questionStyle } : {}),
            multimodalPdfExtractor:
              deps.multimodalPdfExtractor ?? getMultimodalSlideExtractor(),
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

        targetCount = parseOptionalTargetCount(bodyCheck.data.targetCount);
        grade = bodyCheck.data.grade;
        questionStyle = bodyCheck.data.questionStyle;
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
        ...deps,
        sessionStore: store,
        ...(targetCount !== undefined ? { targetCount } : {}),
        ...(preGeneratedQuestions ? { preGeneratedQuestions } : {}),
        ...(grade ? { grade } : {}),
        ...(questionStyle ? { questionStyle } : {}),
      });
      return Response.json(
        {
          sessionId: result.sessionId,
          gameDeck: result.gameDeck,
          ...(result.warning ? { warning: result.warning } : {}),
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
  };
}

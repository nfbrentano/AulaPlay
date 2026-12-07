export type QuizExtractionErrorCode =
  | "NO_EXTRACTABLE_CONTENT"
  | "AI_EXTRACTION_UNAVAILABLE"
  | "INVALID_MULTIMODAL_INPUT";

export class QuizExtractionError extends Error {
  readonly code: QuizExtractionErrorCode;
  readonly httpStatus: 400 | 422 | 503;

  constructor(
    code: QuizExtractionErrorCode,
    message: string,
    httpStatus: 400 | 422 | 503,
  ) {
    super(message);
    this.name = "QuizExtractionError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

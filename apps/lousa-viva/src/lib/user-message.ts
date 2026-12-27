import { getMessages, type AppLocale } from "./i18n";

/** Already written for the user, in their language: shown as it is. */
export class UserMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserMessageError";
  }
}

/** Provider, protocol and code words that mean nothing to a teacher or student. */
const TECHNICAL =
  /firestore|firebase|nvidia|gemini|google|api[\s_-]?key|chave de api|proxy|cors|coop|http|next_public|localhost|servidor node|ooxml|zod|undefined|null|function|identificador|\blote\b|permission|\bfetch|\bnetwork\b|\bat .+:\d+|\/api\/|\(\d{3}\)|AIza|nvapi|\bAQ[A-Za-z0-9._-]{10,}/i;

/** Our own messages are full Portuguese sentences. */
const OWN_SENTENCE = /^(["“]?\p{Lu}).*[.!]$/su;
const PORTUGUESE = /[ãõçáéíóúâê]|\b(não|arquivo|imagem|falha|sala|aula|baralho)\b/i;

export type AiServiceErrorReason = "key" | "busy" | "quota_limit";

/** The AI service answered with an error or did not answer. */
export class AiServiceError extends Error {
  readonly status: number;
  readonly reason: AiServiceErrorReason;

  constructor(
    status: number,
    message: string,
    reason?: AiServiceErrorReason,
  ) {
    super(message);
    this.name = "AiServiceError";
    this.status = status;
    this.reason =
      reason ?? ([400, 401, 403, 404].includes(status) ? "key" : "busy");
  }
}

/** The teacher has no active AI key. */
export class MissingAiKeyError extends Error {
  constructor(message = "missing AI key") {
    super(message);
    this.name = "MissingAiKeyError";
  }
}

/** Saving the deck to the account did not happen. */
export class DeckSaveError extends Error {
  constructor(readonly reason: "size" | "count" | "network") {
    super(`deck not saved: ${reason}`);
    this.name = "DeckSaveError";
  }
}

/**
 * Turns any failure into text that is safe to show: never a stack, a code, a
 * key or a provider name. The original goes to the console.
 *
 * Messages thrown by our own code are in Portuguese, so other languages get the
 * translated `fallback`.
 */
export function toUserMessage(
  error: unknown,
  fallback: string,
  locale: AppLocale,
): string {
  if (error instanceof UserMessageError) return error.message;
  if (error instanceof DeckSaveError) {
    const { deckTooLarge, deckTooManyQuestions, deckSaveOffline } =
      getMessages(locale).errors;
    if (error.reason === "size") return deckTooLarge;
    return error.reason === "count" ? deckTooManyQuestions : deckSaveOffline;
  }
  if (error instanceof MissingAiKeyError) {
    return getMessages(locale).errors.noAiKey;
  }
  if (error) console.error(error);
  if (error instanceof AiServiceError) {
    const { aiKey, aiBusy, aiQuotaLimit } = getMessages(locale).errors;
    if (error.reason === "quota_limit") return aiQuotaLimit;
    return error.reason === "key" ? aiKey : aiBusy;
  }
  if (locale !== "pt-BR" || error instanceof TypeError) return fallback;
  const message = (
    typeof error === "string" ? error : error instanceof Error ? error.message : ""
  ).trim();
  const isOwn =
    message.length <= 300 &&
    OWN_SENTENCE.test(message) &&
    PORTUGUESE.test(message) &&
    !TECHNICAL.test(message);
  return isOwn ? message : fallback;
}

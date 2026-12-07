import { getStacyApiBaseUrl, isStacySimulatorEnabled } from "./env";
import { HttpStatusError } from "./ingest-service";
import { buildMockStacyLessonResponse } from "./mock-stacy-lesson";

export const LESSON_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const STACY_FETCH_TIMEOUT_MS = 6_000;
const RETRYABLE_UPSTREAM_STATUSES = new Set([502, 503, 504]);

export interface StacyClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  retryDelayMs?: number;
}

function isLocalMockStacyBaseUrl(baseUrl: string): boolean {
  if (!isStacySimulatorEnabled()) {
    return false;
  }
  try {
    const parsed = new URL(baseUrl);
    const hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, "");
    return (
      (hostname === "localhost" || hostname === "127.0.0.1") &&
      pathname === "/api/dev/mock-stacy"
    );
  } catch {
    return false;
  }
}

export function validateLessonId(rawLessonId: string): string {
  const trimmed = rawLessonId.trim();
  if (!LESSON_ID_PATTERN.test(trimmed)) {
    throw new HttpStatusError(
      400,
      "INVALID_LESSON_ID",
      "Identificador de aula inválido.",
    );
  }
  return trimmed;
}

export async function fetchStacyLesson(
  lessonId: string,
  token: string,
  options: StacyClientOptions = {},
): Promise<unknown> {
  const safeLessonId = validateLessonId(lessonId);
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    throw new HttpStatusError(
      401,
      "MISSING_TOKEN",
      "Token de acesso da E-Stacy ausente.",
    );
  }

  const baseUrl = (options.baseUrl ?? getStacyApiBaseUrl()).replace(/\/+$/, "");
  const endpoint = `${baseUrl}/api/v1/external/lessons/${encodeURIComponent(safeLessonId)}`;
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? STACY_FETCH_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? 150;
  const useLocalMock = !options.fetchImpl && isLocalMockStacyBaseUrl(baseUrl);

  let lastStatus: number | undefined;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    if (useLocalMock) {
      response = buildMockStacyLessonResponse(
        safeLessonId,
        `Bearer ${trimmedToken}`,
      );
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort(new Error("STACY_API_TIMEOUT"));
      }, timeoutMs);

      try {
        response = await fetchImpl(endpoint, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${trimmedToken}`,
            Accept: "application/json",
          },
          signal: controller.signal,
        });
      } catch {
        clearTimeout(timer);
        // Do not retry timeouts or aborted calls (RNF02)
        throw new HttpStatusError(
          502,
          "STACY_API_UNAVAILABLE",
          "A plataforma E-Stacy demorou para responder ou está indisponível no momento.",
        );
      } finally {
        clearTimeout(timer);
      }
    }

    if (response.ok) {
      try {
        return (await response.json()) as unknown;
      } catch {
        throw new HttpStatusError(
          502,
          "INVALID_STACY_RESPONSE",
          "A API da E-Stacy retornou uma resposta inválida.",
        );
      }
    }

    lastStatus = response.status;
    if (attempt === 0 && RETRYABLE_UPSTREAM_STATUSES.has(response.status)) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      continue;
    }
    break;
  }

  if (lastStatus === 401 || lastStatus === 403) {
    throw new HttpStatusError(
      lastStatus,
      "STACY_UNAUTHORIZED",
      "Sessão ou token da E-Stacy expirado ou sem permissão para esta aula.",
    );
  }
  if (lastStatus === 404) {
    throw new HttpStatusError(
      404,
      "LESSON_NOT_FOUND",
      "Aula não encontrada na E-Stacy.",
    );
  }

  throw new HttpStatusError(
    502,
    "STACY_API_UNAVAILABLE",
    "Não foi possível carregar a aula na E-Stacy no momento.",
  );
}

import { pickDeckLanguages } from "./content-language";
import type {
  GameDeck,
  GameQuestion,
  GameQuestionOption,
  PublicGameSession,
  RealtimeHostStateSync,
} from "@lousa-viva/contracts";
import type { MatchState } from "./game-engine";

export function buildPartyWebSocketUrl(baseWsUrl: string, pin: string): string {
  const cleanBase = baseWsUrl.trim().replace(/\/+$/, "");
  return `${cleanBase}/party/${encodeURIComponent(pin)}`;
}

export async function findAvailableRoomPin(params: {
  lookupRoom: (pin: string) => Promise<unknown | null>;
  generatePin?: () => string;
  maxAttempts?: number;
}): Promise<string | null> {
  const {
    lookupRoom,
    generatePin = () => String(Math.floor(100_000 + Math.random() * 900_000)),
    maxAttempts = 10,
  } = params;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = generatePin();
    const existing = await lookupRoom(candidate).catch(() => null);
    if (!existing) {
      return candidate;
    }
  }
  return null;
}

export function getQrLiveDisplayedOptions(
  currentQuestion: RealtimeHostStateSync["currentQuestion"],
  localQuestion?: GameQuestion,
): GameQuestionOption[] {
  if (currentQuestion?.options && currentQuestion.options.length > 0) {
    return currentQuestion.options;
  }
  if (localQuestion?.options && localQuestion.options.length > 0) {
    return localQuestion.options;
  }
  return (["A", "B", "C", "D"] as const).map((id) => ({ id, text: id }));
}

export function toGameQuestions(
  questions: MatchState["questions"],
): GameQuestion[] {
  return questions.map((q) => {
    const clean = { ...q };
    delete (clean as { enabled?: unknown }).enabled;
    return clean;
  });
}

export function resolveQrLiveDeck(params: {
  initialSession: PublicGameSession | null;
  matchState: MatchState | null;
}): GameDeck | null {
  const { initialSession, matchState } = params;
  if (matchState) {
    const enabled = matchState.questions.filter((q) => q.enabled);
    const chosen = enabled.length > 0 ? enabled : matchState.questions;
    if (chosen.length > 0) {
      const cleanQuestions = toGameQuestions(chosen);
      if (initialSession) {
        return {
          ...initialSession.gameDeck,
          title: matchState.lessonTitle || initialSession.gameDeck.title,
          questions: cleanQuestions,
        };
      }
      return {
        deckId: matchState.deckId,
        lessonId: matchState.lessonId,
        contentHash: matchState.deckId,
        title: matchState.lessonTitle,
        metadata: {
          ...(matchState.subject ? { subject: matchState.subject } : {}),
          ...(matchState.grade ? { grade: matchState.grade } : {}),
          ...pickDeckLanguages(matchState),
          bnccCodes: matchState.bnccCodes,
          extractionMode: "deterministic",
        },
        questions: cleanQuestions,
        createdAt: new Date(matchState.startedAtMs ?? Date.now()).toISOString(),
      };
    }
  }
  return initialSession?.gameDeck ?? null;
}

export interface QrRoomCredentials {
  pin: string;
  hostToken: string;
  realtimeWsUrl: string;
  joinUrl: string;
  qrSvg: string;
  safeNicknamesOnly?: boolean;
  mirrorOptionText?: boolean;
}

const QR_ROOM_KEY_PREFIX = "lousa:qr-room:";

export function saveQrRoomCredentials(
  sessionId: string,
  creds: QrRoomCredentials,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${QR_ROOM_KEY_PREFIX}${sessionId}`,
      JSON.stringify(creds),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadQrRoomCredentials(
  sessionId: string,
): QrRoomCredentials | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(
      `${QR_ROOM_KEY_PREFIX}${sessionId}`,
    );
    return raw ? (JSON.parse(raw) as QrRoomCredentials) : null;
  } catch {
    return null;
  }
}

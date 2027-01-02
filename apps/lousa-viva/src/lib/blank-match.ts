import { createInitialMatchState, gameReducer, type MatchState } from "./game-engine";
import { parseGradeLevel } from "./grade-levels";

/** A game started by hand: one empty question, nothing that could reach the class. */
export function createBlankMatch(params: {
  sessionId: string;
  title: string;
  subject?: string;
  grade?: string;
  ownerUid: string | null;
  now?: Date;
}): MatchState {
  const nowIso = (params.now ?? new Date()).toISOString();
  const subject = params.subject?.trim().slice(0, 80) || undefined;
  const grade = params.grade?.trim().slice(0, 80) || undefined;
  const suffix = params.sessionId.replace(/[^a-z0-9]/gi, "").slice(-16);
  const state = createInitialMatchState({
    sessionId: params.sessionId,
    gameDeck: {
      deckId: `deck_new_${suffix}`,
      lessonId: `lsn_new_${suffix}`,
      contentHash: `new_${suffix}`,
      title: params.title.trim().slice(0, 180),
      metadata: {
        ...(subject ? { subject } : {}),
        ...(grade ? { grade } : {}),
        bnccCodes: [],
        extractionMode: "deterministic",
      },
      questions: [],
      createdAt: nowIso,
    },
    source: "manual_import",
    createdAt: nowIso,
    expiresAt: nowIso,
  });
  const withQuestion = gameReducer(state, {
    type: "ADD_QUESTION",
    question: { timeLimitSeconds: parseGradeLevel(grade)?.seconds ?? 30 },
  });
  return { ...withQuestion, ownerUid: params.ownerUid, edited: false };
}

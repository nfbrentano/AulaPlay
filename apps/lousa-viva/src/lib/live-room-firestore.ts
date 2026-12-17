"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import QRCode from "qrcode";
import {
  GameSessionSummarySchema,
  type GameQuestion,
  type GameSessionPlayerRanking,
  type GameSessionSummary,
  type LiveRoomPacingMode,
  type LiveRoomPlayerFeedback,
  type LiveRoomPublicQuestion,
  type OptionId,
  type RealtimeRoomPhase,
} from "@lousa-viva/contracts";
import { getFirebaseDb, isFirebaseClientConfigured } from "./firebase-client";
import { buildPlayerRankings } from "./pedagogical-report";
import { validatePin } from "./pin";
import { findAvailableRoomPin } from "./realtime-client";

export const LIVE_ROOM_TTL_MS = 4 * 60 * 60 * 1000;
const HOST_DECK_STORAGE_PREFIX = "lousa:live-host:";
const STUDENT_PLAYER_STORAGE_PREFIX = "lousa:live-player:";

export interface LiveRoomHostQuestion extends GameQuestion {
  gameTitle?: string;
}

export interface LiveRoomHostPayload {
  pin: string;
  sessionId: string;
  deckId: string;
  lessonId: string;
  title: string;
  subject?: string;
  grade?: string;
  bnccCodes: string[];
  pacingMode: LiveRoomPacingMode;
  allowCustomName: boolean;
  totalGames: number;
  questions: LiveRoomHostQuestion[];
  startedAtMs?: number;
}

export interface LiveRoomDoc {
  pin: string;
  ownerUid: string;
  sessionId: string;
  title: string;
  pacingMode: LiveRoomPacingMode;
  allowCustomName: boolean;
  phase: RealtimeRoomPhase;
  currentQuestionIndex: number;
  totalQuestions: number;
  totalGames: number;
  activeGameTitle: string;
  questionsPublic: LiveRoomPublicQuestion[];
  currentQuestion: LiveRoomPublicQuestion | null;
  distribution: Record<OptionId, number>;
  answeredCount: number;
  playerCount: number;
  rankings: GameSessionPlayerRanking[];
  createdAtMs: number;
  expiresAtMs: number;
}

export interface LiveRoomPlayerDoc {
  playerId: string;
  nickname: string;
  score: number;
  correctCount: number;
  answeredCount: number;
  streak: number;
  totalResponseMs: number;
  kicked: boolean;
  lastFeedback: LiveRoomPlayerFeedback | null;
  joinedAtMs: number;
}

export interface LiveRoomAnswerDoc {
  answerId: string;
  playerId: string;
  questionId: string;
  optionId: OptionId;
  responseMs: number;
  submittedAtMs: number;
}

export interface CreatedLiveRoomResult {
  pin: string;
  joinUrl: string;
  qrSvg: string;
  sessionId: string;
  title: string;
}

export function createEmptyDistribution(): Record<OptionId, number> {
  return { A: 0, B: 0, C: 0, D: 0 };
}

export function toLiveRoomPublicQuestions(
  questions: readonly LiveRoomHostQuestion[],
): LiveRoomPublicQuestion[] {
  const total = questions.length;
  return questions.map((q, idx) => ({
    id: q.id,
    questionNumber: idx + 1,
    totalQuestions: total,
    ...(q.gameTitle ? { gameTitle: q.gameTitle } : {}),
    type: q.type,
    prompt: q.prompt,
    options: q.options.map((opt) => ({ id: opt.id, text: opt.text })),
    timeLimitSeconds: q.timeLimitSeconds,
    points: q.points,
  }));
}

export function toLiveRoomCurrentQuestion(
  question: LiveRoomHostQuestion,
  questionNumber: number,
  totalQuestions: number,
  startedAtMs: number,
  reveal: boolean,
): LiveRoomPublicQuestion {
  const deadlineMs = startedAtMs + question.timeLimitSeconds * 1000;
  return {
    id: question.id,
    questionNumber,
    totalQuestions,
    ...(question.gameTitle ? { gameTitle: question.gameTitle } : {}),
    type: question.type,
    prompt: question.prompt,
    options: question.options.map((opt) => ({ id: opt.id, text: opt.text })),
    timeLimitSeconds: question.timeLimitSeconds,
    points: question.points,
    startedAtMs,
    deadlineMs,
    ...(reveal
      ? {
          correctOptionId: question.correctOptionId,
          ...(question.explanation ? { explanation: question.explanation } : {}),
        }
      : {}),
  };
}

export function computeLiveAnswerScore(params: {
  isCorrect: boolean;
  basePoints: number;
  responseMs: number;
  timeLimitSeconds: number;
  nextStreak: number;
}): number {
  if (!params.isCorrect) {
    return 0;
  }
  const limitMs = Math.max(1000, params.timeLimitSeconds * 1000);
  const clampedMs = Math.max(0, Math.min(limitMs, params.responseMs));
  const speedRatio = 1 - clampedMs / limitMs;
  const speedBonus = Math.round(speedRatio * 300);
  const streakBonus = Math.min(Math.max(0, params.nextStreak - 1), 4) * 100;
  return params.basePoints + speedBonus + streakBonus;
}

export function buildLiveRoomSummary(params: {
  host: LiveRoomHostPayload;
  players: readonly LiveRoomPlayerDoc[];
  answers: readonly LiveRoomAnswerDoc[];
  startedAtMs: number | null;
  completedAt?: Date;
}): GameSessionSummary {
  const completedAt = params.completedAt ?? new Date();
  const activePlayers = params.players.filter((p) => !p.kicked);
  const rankings = buildPlayerRankings(
    activePlayers.map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      score: p.score,
      correctCount: p.correctCount,
      answeredCount: p.answeredCount,
      totalResponseMs: p.totalResponseMs,
    })),
  );

  const answersByQuestion = new Map<string, LiveRoomAnswerDoc[]>();
  for (const ans of params.answers) {
    const list = answersByQuestion.get(ans.questionId) ?? [];
    list.push(ans);
    answersByQuestion.set(ans.questionId, list);
  }

  const questionStats = params.host.questions.map((q) => {
    const qAnswers = answersByQuestion.get(q.id) ?? [];
    const totalAnswers = qAnswers.length;
    const correctAnswers = qAnswers.filter(
      (a) => a.optionId === q.correctOptionId,
    ).length;
    const accuracyPercent =
      totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;

    return {
      questionId: q.id,
      prompt: q.prompt,
      correctOptionId: q.correctOptionId,
      ...(q.explanation ? { explanation: q.explanation } : {}),
      ...(q.bnccCode ? { bnccCode: q.bnccCode } : {}),
      totalAnswers,
      correctAnswers,
      accuracyPercent,
    };
  });

  const totalAnswersAll = questionStats.reduce(
    (sum, item) => sum + item.totalAnswers,
    0,
  );
  const totalCorrectAll = questionStats.reduce(
    (sum, item) => sum + item.correctAnswers,
    0,
  );
  const overallAccuracy =
    totalAnswersAll > 0
      ? Math.round((totalCorrectAll / totalAnswersAll) * 100)
      : 0;

  const durationSeconds = params.startedAtMs
    ? Math.max(
        0,
        Math.round((completedAt.getTime() - params.startedAtMs) / 1000),
      )
    : 0;

  return GameSessionSummarySchema.parse({
    sessionId: params.host.sessionId,
    deckId: params.host.deckId,
    lessonId: params.host.lessonId,
    lessonTitle: params.host.title,
    ...(params.host.subject ? { subject: params.host.subject } : {}),
    ...(params.host.grade ? { grade: params.host.grade } : {}),
    bnccCodes: params.host.bnccCodes,
    mode: "qr_live",
    dynamic: "classic",
    totalParticipants: activePlayers.length,
    overallAccuracy,
    questionStats,
    playerRankings: rankings,
    completedAt: completedAt.toISOString(),
    durationSeconds,
  });
}

export async function generateLiveRoomQrSvg(joinUrl: string): Promise<string> {
  return QRCode.toString(joinUrl, {
    type: "svg",
    width: 260,
    margin: 2,
  });
}

export function saveLiveRoomHostPayload(payload: LiveRoomHostPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${HOST_DECK_STORAGE_PREFIX}${payload.pin}`,
      JSON.stringify(payload),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLiveRoomHostPayload(
  pin: string,
): LiveRoomHostPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${HOST_DECK_STORAGE_PREFIX}${pin}`);
    return raw ? (JSON.parse(raw) as LiveRoomHostPayload) : null;
  } catch {
    return null;
  }
}

export function getOrCreateStudentPlayerId(pin: string): string {
  if (typeof window === "undefined") {
    return `pl_${Math.random().toString(36).slice(2, 12)}`;
  }
  const key = `${STUDENT_PLAYER_STORAGE_PREFIX}${pin}`;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
        : `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapTimestampMs(value: unknown, fallback = Date.now()): number {
  if (value && typeof (value as Timestamp).toMillis === "function") {
    return (value as Timestamp).toMillis();
  }
  return fallback;
}

function parseLiveRoomDoc(
  pin: string,
  data: Record<string, unknown>,
): LiveRoomDoc | null {
  if (typeof data.ownerUid !== "string" || typeof data.title !== "string") {
    return null;
  }
  return {
    pin: typeof data.pin === "string" ? data.pin : pin,
    ownerUid: data.ownerUid,
    sessionId: typeof data.sessionId === "string" ? data.sessionId : "",
    title: data.title,
    pacingMode:
      data.pacingMode === "self_paced" ? "self_paced" : "live_sync",
    allowCustomName: Boolean(data.allowCustomName),
    phase: (data.phase as RealtimeRoomPhase) ?? "LOBBY",
    currentQuestionIndex:
      typeof data.currentQuestionIndex === "number"
        ? data.currentQuestionIndex
        : 0,
    totalQuestions:
      typeof data.totalQuestions === "number" ? data.totalQuestions : 1,
    totalGames: typeof data.totalGames === "number" ? data.totalGames : 1,
    activeGameTitle:
      typeof data.activeGameTitle === "string"
        ? data.activeGameTitle
        : data.title,
    questionsPublic: parseJsonSafe<LiveRoomPublicQuestion[]>(
      data.questionsPublicJson,
      [],
    ),
    currentQuestion: parseJsonSafe<LiveRoomPublicQuestion | null>(
      data.currentQuestionJson,
      null,
    ),
    distribution: parseJsonSafe<Record<OptionId, number>>(
      data.distributionJson,
      createEmptyDistribution(),
    ),
    answeredCount:
      typeof data.answeredCount === "number" ? data.answeredCount : 0,
    playerCount: typeof data.playerCount === "number" ? data.playerCount : 0,
    rankings: parseJsonSafe<GameSessionPlayerRanking[]>(
      data.rankingsJson,
      [],
    ),
    createdAtMs: mapTimestampMs(data.createdAt),
    expiresAtMs: mapTimestampMs(data.expiresAt, Date.now() + LIVE_ROOM_TTL_MS),
  };
}

export async function lookupLiveRoom(rawPin: string): Promise<LiveRoomDoc | null> {
  const pin = validatePin(rawPin);
  if (!pin || !isFirebaseClientConfigured()) {
    return null;
  }
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "liveRooms", pin));
  if (!snap.exists()) {
    return null;
  }
  const parsed = parseLiveRoomDoc(pin, snap.data() as Record<string, unknown>);
  if (!parsed || parsed.expiresAtMs <= Date.now()) {
    return null;
  }
  return parsed;
}

export async function listTeacherActiveLiveRooms(
  ownerUid: string,
  maxItems: number = 20,
): Promise<LiveRoomDoc[]> {
  if (!isFirebaseClientConfigured() || !ownerUid) {
    return [];
  }
  const db = getFirebaseDb();
  const safeLimit = Math.max(1, Math.min(50, maxItems));
  const roomsQuery = query(
    collection(db, "liveRooms"),
    where("ownerUid", "==", ownerUid),
    orderBy("createdAt", "desc"),
    limit(safeLimit),
  );
  const snap = await getDocs(roomsQuery);
  const now = Date.now();
  const rooms: LiveRoomDoc[] = [];
  for (const docSnap of snap.docs) {
    const parsed = parseLiveRoomDoc(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    );
    if (parsed && parsed.expiresAtMs > now) {
      rooms.push(parsed);
    }
  }
  return rooms;
}

export async function createLiveRoom(params: {
  ownerUid: string;
  sessionId: string;
  deckId: string;
  lessonId: string;
  title: string;
  subject?: string;
  grade?: string;
  bnccCodes: string[];
  pacingMode: LiveRoomPacingMode;
  allowCustomName: boolean;
  questions: readonly LiveRoomHostQuestion[];
  totalGames: number;
  origin: string;
}): Promise<CreatedLiveRoomResult> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado neste ambiente.");
  }
  if (params.questions.length === 0) {
    throw new Error("É necessário pelo menos 1 questão ativa para criar uma sala.");
  }

  const pin = await findAvailableRoomPin({
    lookupRoom: lookupLiveRoom,
    maxAttempts: 12,
  });
  if (!pin) {
    throw new Error(
      "Não foi possível alocar um PIN livre de 6 dígitos agora. Tente novamente.",
    );
  }

  const cleanOrigin = params.origin.replace(/\/+$/, "");
  const joinUrl = `${cleanOrigin}/j/${pin}`;
  const qrSvg = await generateLiveRoomQrSvg(joinUrl);
  const publicQuestions = toLiveRoomPublicQuestions(params.questions);
  const activeGameTitle =
    params.questions[0]?.gameTitle?.trim() || params.title.trim();

  const db = getFirebaseDb();
  const roomRef = doc(db, "liveRooms", pin);
  const expiresAt = Timestamp.fromMillis(Date.now() + LIVE_ROOM_TTL_MS);

  await setDoc(roomRef, {
    pin,
    ownerUid: params.ownerUid,
    sessionId: params.sessionId.trim().slice(0, 80),
    title: params.title.trim().slice(0, 180) || "AulaPlay",
    pacingMode: params.pacingMode,
    allowCustomName: params.allowCustomName,
    phase: "LOBBY",
    currentQuestionIndex: 0,
    totalQuestions: params.questions.length,
    totalGames: Math.max(1, Math.min(50, params.totalGames)),
    activeGameTitle: activeGameTitle.slice(0, 180),
    questionsPublicJson: JSON.stringify(publicQuestions),
    currentQuestionJson: null,
    distributionJson: JSON.stringify(createEmptyDistribution()),
    answeredCount: 0,
    playerCount: 0,
    rankingsJson: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt,
  });

  saveLiveRoomHostPayload({
    pin,
    sessionId: params.sessionId,
    deckId: params.deckId,
    lessonId: params.lessonId,
    title: params.title,
    ...(params.subject ? { subject: params.subject } : {}),
    ...(params.grade ? { grade: params.grade } : {}),
    bnccCodes: params.bnccCodes,
    pacingMode: params.pacingMode,
    allowCustomName: params.allowCustomName,
    totalGames: params.totalGames,
    questions: [...params.questions],
    startedAtMs: Date.now(),
  });

  return {
    pin,
    joinUrl,
    qrSvg,
    sessionId: params.sessionId,
    title: params.title,
  };
}

export async function updateLiveRoomHostState(
  pin: string,
  patch: {
    phase?: RealtimeRoomPhase;
    currentQuestionIndex?: number;
    activeGameTitle?: string;
    currentQuestion?: LiveRoomPublicQuestion | null;
    distribution?: Record<OptionId, number>;
    answeredCount?: number;
    playerCount?: number;
    rankings?: GameSessionPlayerRanking[] | null;
  },
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  const roomRef = doc(db, "liveRooms", pin);
  const expiresAt = Timestamp.fromMillis(Date.now() + LIVE_ROOM_TTL_MS);

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    expiresAt,
  };
  if (patch.phase !== undefined) payload.phase = patch.phase;
  if (patch.currentQuestionIndex !== undefined) {
    payload.currentQuestionIndex = patch.currentQuestionIndex;
  }
  if (patch.activeGameTitle !== undefined) {
    payload.activeGameTitle = patch.activeGameTitle.slice(0, 180);
  }
  if (patch.currentQuestion !== undefined) {
    payload.currentQuestionJson = patch.currentQuestion
      ? JSON.stringify(patch.currentQuestion)
      : null;
  }
  if (patch.distribution !== undefined) {
    payload.distributionJson = JSON.stringify(patch.distribution);
  }
  if (patch.answeredCount !== undefined) {
    payload.answeredCount = patch.answeredCount;
  }
  if (patch.playerCount !== undefined) {
    payload.playerCount = patch.playerCount;
  }
  if (patch.rankings !== undefined) {
    payload.rankingsJson = patch.rankings
      ? JSON.stringify(patch.rankings)
      : null;
  }

  await updateDoc(roomRef, payload);
}

export async function deleteLiveRoom(pin: string): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "liveRooms", pin));
}

export function subscribeToLiveRoom(
  pin: string,
  onData: (room: LiveRoomDoc | null) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData(null);
    return () => {};
  }
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "liveRooms", pin),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const parsed = parseLiveRoomDoc(
        pin,
        snap.data() as Record<string, unknown>,
      );
      if (!parsed || parsed.expiresAtMs <= Date.now()) {
        onData(null);
        return;
      }
      onData(parsed);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeToLiveRoomPlayers(
  pin: string,
  onData: (players: LiveRoomPlayerDoc[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData([]);
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(collection(db, "liveRooms", pin, "players"), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const players: LiveRoomPlayerDoc[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          playerId:
            typeof d.playerId === "string" ? d.playerId : docSnap.id,
          nickname:
            typeof d.nickname === "string" ? d.nickname : "Participante",
          score: typeof d.score === "number" ? d.score : 0,
          correctCount:
            typeof d.correctCount === "number" ? d.correctCount : 0,
          answeredCount:
            typeof d.answeredCount === "number" ? d.answeredCount : 0,
          streak: typeof d.streak === "number" ? d.streak : 0,
          totalResponseMs:
            typeof d.totalResponseMs === "number" ? d.totalResponseMs : 0,
          kicked: Boolean(d.kicked),
          lastFeedback: parseJsonSafe<LiveRoomPlayerFeedback | null>(
            d.lastFeedbackJson,
            null,
          ),
          joinedAtMs: mapTimestampMs(d.joinedAt),
        };
      });
      onData(players);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeToLiveRoomAnswers(
  pin: string,
  onData: (answers: LiveRoomAnswerDoc[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData([]);
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(collection(db, "liveRooms", pin, "answers"), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const answers: LiveRoomAnswerDoc[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          answerId: typeof d.answerId === "string" ? d.answerId : docSnap.id,
          playerId: typeof d.playerId === "string" ? d.playerId : "",
          questionId: typeof d.questionId === "string" ? d.questionId : "",
          optionId: (d.optionId as OptionId) ?? "A",
          responseMs: typeof d.responseMs === "number" ? d.responseMs : 0,
          submittedAtMs: mapTimestampMs(d.submittedAt),
        };
      });
      onData(answers);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export function subscribeToSinglePlayer(
  pin: string,
  playerId: string,
  onData: (player: LiveRoomPlayerDoc | null) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured() || !playerId) {
    onData(null);
    return () => {};
  }
  const db = getFirebaseDb();
  return onSnapshot(
    doc(db, "liveRooms", pin, "players", playerId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        playerId: typeof d.playerId === "string" ? d.playerId : snap.id,
        nickname:
          typeof d.nickname === "string" ? d.nickname : "Participante",
        score: typeof d.score === "number" ? d.score : 0,
        correctCount: typeof d.correctCount === "number" ? d.correctCount : 0,
        answeredCount:
          typeof d.answeredCount === "number" ? d.answeredCount : 0,
        streak: typeof d.streak === "number" ? d.streak : 0,
        totalResponseMs:
          typeof d.totalResponseMs === "number" ? d.totalResponseMs : 0,
        kicked: Boolean(d.kicked),
        lastFeedback: parseJsonSafe<LiveRoomPlayerFeedback | null>(
          d.lastFeedbackJson,
          null,
        ),
        joinedAtMs: mapTimestampMs(d.joinedAt),
      });
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function joinLiveRoomAsStudent(params: {
  pin: string;
  playerId: string;
  nickname: string;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado.");
  }
  const db = getFirebaseDb();
  const playerRef = doc(db, "liveRooms", params.pin, "players", params.playerId);
  const existing = await getDoc(playerRef);
  if (existing.exists()) {
    return;
  }

  await setDoc(playerRef, {
    playerId: params.playerId,
    nickname: params.nickname.trim().slice(0, 24),
    score: 0,
    correctCount: 0,
    answeredCount: 0,
    streak: 0,
    totalResponseMs: 0,
    kicked: false,
    lastFeedbackJson: null,
    joinedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  });
}

export async function submitLiveRoomAnswer(params: {
  pin: string;
  playerId: string;
  questionId: string;
  optionId: OptionId;
  responseMs: number;
}): Promise<"accepted" | "duplicate"> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado.");
  }
  const db = getFirebaseDb();
  const answerId = `${params.playerId}_${params.questionId}`;
  const answerRef = doc(db, "liveRooms", params.pin, "answers", answerId);
  try {
    await setDoc(answerRef, {
      answerId,
      playerId: params.playerId,
      questionId: params.questionId,
      optionId: params.optionId,
      responseMs: Math.max(0, Math.min(3_600_000, Math.round(params.responseMs))),
      submittedAt: serverTimestamp(),
    });
    return "accepted";
  } catch (err) {
    const code = (err as { code?: string } | null)?.code ?? "";
    if (code === "permission-denied" || code === "already-exists") {
      return "duplicate";
    }
    throw err;
  }
}

export async function updateLiveRoomPlayerScore(params: {
  pin: string;
  playerId: string;
  score: number;
  correctCount: number;
  answeredCount: number;
  streak: number;
  totalResponseMs: number;
  lastFeedback: LiveRoomPlayerFeedback | null;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  await updateDoc(doc(db, "liveRooms", params.pin, "players", params.playerId), {
    score: Math.max(0, Math.round(params.score)),
    correctCount: Math.max(0, Math.round(params.correctCount)),
    answeredCount: Math.max(0, Math.round(params.answeredCount)),
    streak: Math.max(0, Math.round(params.streak)),
    totalResponseMs: Math.max(0, Math.round(params.totalResponseMs)),
    lastFeedbackJson: params.lastFeedback
      ? JSON.stringify(params.lastFeedback)
      : null,
    lastActiveAt: serverTimestamp(),
  });
}

export async function kickLiveRoomPlayer(
  pin: string,
  playerId: string,
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  await updateDoc(doc(db, "liveRooms", pin, "players", playerId), {
    kicked: true,
    lastActiveAt: serverTimestamp(),
  });
}

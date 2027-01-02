"use client";

import { isSafeQuestionImageUrl } from "./ai-question-image";
import { pickDeckLanguages } from "./content-language";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  getDocFromServer,
} from "firebase/firestore";
import QRCode from "qrcode";
import {
  GameSessionSummarySchema,
  type CryptoHackConfig,
  type CryptoHackEvent,
  type CryptoHackEventType,
  type CryptoHackPlayerFeedback,
  type CryptoHackTerminalRewardType,
  type GameQuestion,
  type GameSessionPlayerRanking,
  type GameSessionSummary,
  type LiveRoomPacingMode,
  type LiveRoomPlayerFeedback,
  type LiveRoomPublicQuestion,
  type OptionId,
  type RealtimeRoomPhase,
  type ContentLanguage,
} from "@lousa-viva/contracts";
import {
  DEFAULT_CRYPTO_HACK_CONFIG,
  sha256Hex,
  stripCycleQuestionSuffix,
  toPublicPlayerId,
} from "./crypto-hack";
import {
  computeLiveQuestionProgress,
  type LiveQuestionProgress,
} from "./live-room-grading";

export {
  computeLiveQuestionProgress,
  sha256Hex,
  toPublicPlayerId,
  type LiveQuestionProgress,
};
import {
  createPagedAnswerFeed,
  LIVE_ANSWERS_PAGE_SIZE,
  type LiveAnswersState,
} from "./live-room-answer-feed";
import {
  buildTeamStandings,
  findLiveTeam,
  parseTeamCount,
  toSessionTeamRankings,
  LIVE_ROOM_PLAYER_LIMIT,
  type LiveTeamStanding,
} from "./live-room-teams";
import {
  assertListReachedServer,
  getFirebaseDb,
  isFirebaseClientConfigured,
} from "./firebase-client";
import { buildPlayerRankings } from "./pedagogical-report";
import { validatePin } from "./pin";
import { findAvailableRoomPin } from "./realtime-client";

export const LIVE_ROOM_TTL_MS = 4 * 60 * 60 * 1000;
/** Minimum interval between background sync writes on `/liveRooms/{pin}` to protect Spark Free quota. */
export const LIVE_ROOM_SYNC_THROTTLE_MS = 1_500;
const HOST_DECK_STORAGE_PREFIX = "lousa:live-host:";
const STUDENT_PLAYER_STORAGE_PREFIX = "lousa:live-player:";
const HOST_CRYPTO_CONSUMED_STORAGE_PREFIX = "lousa:live-crypto-consumed:";

export type LiveRoomDynamic = "classic" | "speed_quiz" | "crypto_hack";
export type LiveRoomLocale = "pt-BR" | "en-US";

export interface LiveRoomHostQuestion extends GameQuestion {
  gameTitle?: string;
  language?: ContentLanguage;
  optionsLanguage?: ContentLanguage;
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
  dynamic?: LiveRoomDynamic;
  cryptoConfig?: CryptoHackConfig;
  locale?: LiveRoomLocale;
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
  dynamic: LiveRoomDynamic;
  cryptoConfig: CryptoHackConfig | null;
  locale: LiveRoomLocale | null;
  pacingMode: LiveRoomPacingMode;
  allowCustomName: boolean;
  /** Missing in rooms opened before read aloud: listening is on. */
  studentReadAloud?: boolean;
  studentOnlineVoice?: boolean;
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
  /** Null in individual rooms. */
  teamCount: number | null;
  /** The only standings phones receive in team rooms. */
  teamStandings: LiveTeamStanding[];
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
  left?: boolean;
  leftAtMs?: number | null;
  lastFeedback: LiveRoomPlayerFeedback | null;
  passwordOptions?: string[];
  shieldActive?: boolean;
  hackFeedback?: CryptoHackPlayerFeedback | null;
  joinedAtMs: number;
  /** Written only by the teacher screen. */
  teamId?: string | null;
  /** The student no longer counts in the size of the team. */
  teamReleased?: boolean;
}

export interface CryptoHackRequestDoc {
  requestId: string;
  attackerId: string;
  questionId: string;
  attackerNickname: string;
  kind: "terminal_reward" | "hack_attempt";
  terminalIndex: number;
  rewardType?: CryptoHackTerminalRewardType;
  deltaPoints?: number | null;
  targetId?: string | null;
  guessedPassword?: string | null;
  createdAtMs: number;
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

function pickSafeQuestionImage(question: LiveRoomHostQuestion): {
  imageUrl?: string;
  imageAlt?: string;
} {
  const url = question.imageUrl?.trim();
  if (!url || !isSafeQuestionImageUrl(url)) {
    return {};
  }
  const alt = question.imageAlt?.trim().slice(0, 240);
  return {
    imageUrl: url,
    ...(alt ? { imageAlt: alt } : {}),
  };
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
    ...pickDeckLanguages(q),
    type: q.type,
    prompt: q.prompt,
    ...pickSafeQuestionImage(q),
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
  options?: {
    deadlineMs?: number;
    pausedRemainingMs?: number;
  },
): LiveRoomPublicQuestion {
  const deadlineMs =
    typeof options?.deadlineMs === "number"
      ? options.deadlineMs
      : startedAtMs + question.timeLimitSeconds * 1000;
  return {
    id: question.id,
    questionNumber,
    totalQuestions,
    ...(qHasGameTitle(question) ? { gameTitle: question.gameTitle } : {}),
    ...pickDeckLanguages(question),
    type: question.type,
    prompt: question.prompt,
    ...pickSafeQuestionImage(question),
    options: question.options.map((opt) => ({ id: opt.id, text: opt.text })),
    timeLimitSeconds: question.timeLimitSeconds,
    points: question.points,
    startedAtMs,
    deadlineMs,
    ...(typeof options?.pausedRemainingMs === "number"
      ? { pausedRemainingMs: Math.max(0, Math.round(options.pausedRemainingMs)) }
      : {}),
    ...(reveal
      ? {
          correctOptionId: question.correctOptionId,
          ...(question.explanation ? { explanation: question.explanation } : {}),
        }
      : {}),
  };
}

function qHasGameTitle(question: LiveRoomHostQuestion): boolean {
  return Boolean(question.gameTitle);
}

export function computeQuestionRemainingTimer(params: {
  startedAtMs?: number;
  deadlineMs?: number;
  pausedRemainingMs?: number;
  timeLimitSeconds: number;
  nowMs?: number;
}): {
  remainingMs: number;
  remainingSeconds: number;
  progressPercent: number;
  expired: boolean;
  paused: boolean;
} {
  const totalMs = Math.max(1000, params.timeLimitSeconds * 1000);
  if (typeof params.pausedRemainingMs === "number") {
    const remainingMs = Math.max(0, params.pausedRemainingMs);
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    const progressPercent = Math.min(
      100,
      Math.max(0, (remainingMs / totalMs) * 100),
    );
    return {
      remainingMs,
      remainingSeconds,
      progressPercent,
      expired: false,
      paused: true,
    };
  }
  const now = params.nowMs ?? Date.now();
  const effectiveDeadline =
    typeof params.deadlineMs === "number" && params.deadlineMs > 0
      ? params.deadlineMs
      : typeof params.startedAtMs === "number" && params.startedAtMs > 0
        ? params.startedAtMs + totalMs
        : now + totalMs;
  const remainingMs = Math.max(0, effectiveDeadline - now);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const progressPercent = Math.min(
    100,
    Math.max(0, (remainingMs / totalMs) * 100),
  );
  return {
    remainingMs,
    remainingSeconds,
    progressPercent,
    expired: remainingMs <= 0,
    paused: false,
  };
}

export function computeLiveAnswerScore(params: {
  isCorrect: boolean;
  basePoints: number;
  responseMs: number;
  timeLimitSeconds: number;
  nextStreak: number;
  dynamic?: LiveRoomDynamic;
}): number {
  if (!params.isCorrect) {
    return 0;
  }
  const limitMs = Math.max(1000, params.timeLimitSeconds * 1000);
  const clampedMs = Math.max(0, Math.min(limitMs, params.responseMs));
  if (params.dynamic === "speed_quiz") {
    const speedFactor = Math.max(0.5, 1 - clampedMs / limitMs);
    return Math.round(params.basePoints * speedFactor);
  }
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
  /** Set in team rooms. */
  teamCount?: number | null;
  locale?: string;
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

  const teamLocale = params.locale ?? params.host.locale ?? "pt-BR";
  const teamRankings = params.teamCount
    ? toSessionTeamRankings(
        buildTeamStandings(
          activePlayers,
          params.teamCount,
          new Set(params.answers.map((a) => a.playerId)),
        ),
        teamLocale,
      )
    : null;
  const teamByPlayer = new Map(
    activePlayers.map((p) => [p.playerId, p.teamId]),
  );

  const answersByQuestion = new Map<string, LiveRoomAnswerDoc[]>();
  for (const ans of params.answers) {
    const canonicalQuestionId = stripCycleQuestionSuffix(ans.questionId);
    const list = answersByQuestion.get(canonicalQuestionId) ?? [];
    list.push(ans);
    answersByQuestion.set(canonicalQuestionId, list);
  }

  const questionStats = params.host.questions.map((q) => {
    const qAnswers = answersByQuestion.get(q.id) ?? [];
    const totalAnswers = qAnswers.length;
    const correctAnswers = qAnswers.filter(
      (a) => a.optionId === q.correctOptionId,
    ).length;
    const accuracyPercent =
      totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;
    const optionCounts: Partial<Record<OptionId, number>> = {};
    for (const opt of q.options) {
      optionCounts[opt.id] = 0;
    }
    for (const ans of qAnswers) {
      optionCounts[ans.optionId] = (optionCounts[ans.optionId] ?? 0) + 1;
    }

    return {
      questionId: q.id,
      prompt: q.prompt,
      correctOptionId: q.correctOptionId,
      ...(q.explanation ? { explanation: q.explanation } : {}),
      ...(q.bnccCode ? { bnccCode: q.bnccCode } : {}),
      totalAnswers,
      correctAnswers,
      accuracyPercent,
      optionCounts,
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
    dynamic: params.host.dynamic ?? "classic",
    totalParticipants: activePlayers.length,
    overallAccuracy,
    questionStats,
    playerRankings: teamRankings
      ? rankings.map((entry) => {
          const team = findLiveTeam(teamByPlayer.get(entry.playerId), teamLocale);
          return team ? { ...entry, teamId: team.id } : entry;
        })
      : rankings,
    ...(teamRankings ? { teamRankings } : {}),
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

/**
 * Generates a high-entropy (128-bit CSPRNG hex) private `playerId` token for new room joins.
 */
export function generatePrivatePlayerId(): string {
  if (typeof crypto !== "undefined") {
    if (typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
        "",
      );
      return `pl_${hex}`;
    }
    if (typeof crypto.randomUUID === "function") {
      return `pl_${crypto.randomUUID().replace(/-/g, "")}`;
    }
  }
  const fallbackHex = Array.from({ length: 32 }, () =>
    Math.floor(Math.random() * 16).toString(16),
  ).join("");
  return `pl_${fallbackHex}`;
}

export function getOrCreateStudentPlayerId(pin: string): string {
  if (typeof window === "undefined") {
    return generatePrivatePlayerId();
  }
  const key = `${STUDENT_PLAYER_STORAGE_PREFIX}${pin}`;
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{16,64}$/.test(existing)) {
      return existing;
    }
    const generated = generatePrivatePlayerId();
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return generatePrivatePlayerId();
  }
}

/**
 * Converts internal player rankings into public rankings safe for `/liveRooms/{pin}`:
 * replaces every private `playerId` with its one-way `toPublicPlayerId(playerId)` and
 * optionally attaches public decoy `passwordOptions` for Crypto Hack opponents.
 */
export function toPublicPlayerRankings(
  rankings: readonly GameSessionPlayerRanking[],
  options?:
    | ReadonlyMap<string, readonly string[] | undefined>
    | {
        passwordOptionsByPlayerId?: ReadonlyMap<
          string,
          readonly string[] | undefined
        >;
      },
): GameSessionPlayerRanking[] {
  const passwordMap:
    | ReadonlyMap<string, readonly string[] | undefined>
    | undefined =
    options && "get" in options
      ? options
      : options?.passwordOptionsByPlayerId;
  return rankings.map((entry) => {
    const rawOpts: readonly string[] | undefined =
      passwordMap?.get(entry.playerId) ?? entry.passwordOptions;
    const cleanOpts =
      rawOpts && rawOpts.length > 0
        ? rawOpts
            .map((opt: string) => opt.trim())
            .filter(Boolean)
            .slice(0, 4)
        : undefined;
    const { passwordOptions: _ignored, ...rest } = entry;
    void _ignored;
    return {
      ...rest,
      playerId: toPublicPlayerId(entry.playerId),
      ...(cleanOpts && cleanOpts.length > 0
        ? { passwordOptions: cleanOpts }
        : {}),
    };
  });
}

export function loadConsumedCryptoHackKeys(
  pin: string,
  sessionKey?: string,
): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const suffix = sessionKey ? `${pin}:${sessionKey}` : pin;
    const raw = window.sessionStorage.getItem(
      `${HOST_CRYPTO_CONSUMED_STORAGE_PREFIX}${suffix}`,
    );
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === "string" && item.length > 0),
    );
  } catch {
    return new Set();
  }
}

export function saveConsumedCryptoHackKeys(
  pin: string,
  keys: Iterable<string>,
  sessionKey?: string,
): void {
  if (typeof window === "undefined") return;
  try {
    const suffix = sessionKey ? `${pin}:${sessionKey}` : pin;
    window.sessionStorage.setItem(
      `${HOST_CRYPTO_CONSUMED_STORAGE_PREFIX}${suffix}`,
      JSON.stringify([...keys]),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStudentPlayerSession(pin: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${STUDENT_PLAYER_STORAGE_PREFIX}${pin}`);
  } catch {
    // Ignore storage removal errors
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

function parseLiveRoomDynamic(value: unknown): LiveRoomDynamic {
  if (value === "speed_quiz") return "speed_quiz";
  if (value === "crypto_hack") return "crypto_hack";
  return "classic";
}

function parseLiveRoomLocale(value: unknown): LiveRoomLocale | null {
  if (value === "pt-BR" || value === "en-US") return value;
  return null;
}

function parseLiveRoomDoc(
  pin: string,
  data: Record<string, unknown>,
): LiveRoomDoc | null {
  if (typeof data.ownerUid !== "string" || typeof data.title !== "string") {
    return null;
  }
  const dynamic = parseLiveRoomDynamic(data.dynamic);
  return {
    pin: typeof data.pin === "string" ? data.pin : pin,
    ownerUid: data.ownerUid,
    sessionId: typeof data.sessionId === "string" ? data.sessionId : "",
    title: data.title,
    dynamic,
    cryptoConfig: parseJsonSafe<CryptoHackConfig | null>(
      data.cryptoConfigJson,
      dynamic === "crypto_hack" ? { ...DEFAULT_CRYPTO_HACK_CONFIG } : null,
    ),
    locale: parseLiveRoomLocale(data.locale),
    pacingMode:
      data.pacingMode === "self_paced" ? "self_paced" : "live_sync",
    allowCustomName: Boolean(data.allowCustomName),
    studentReadAloud: data.studentReadAloud !== false,
    studentOnlineVoice: data.studentOnlineVoice === true,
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
    teamCount: parseTeamCount(data.teamCount),
    teamStandings: parseJsonSafe<LiveTeamStanding[]>(
      data.teamStandingsJson,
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
  assertListReachedServer(snap);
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
  dynamic?: LiveRoomDynamic;
  cryptoConfig?: CryptoHackConfig;
  locale?: LiveRoomLocale;
  pacingMode: LiveRoomPacingMode;
  allowCustomName: boolean;
  studentReadAloud?: boolean;
  studentOnlineVoice?: boolean;
  questions: readonly LiveRoomHostQuestion[];
  totalGames: number;
  origin: string;
  /** Set to play in teams. Ignored in Crypto Hack. */
  teamCount?: number;
}): Promise<CreatedLiveRoomResult> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("As salas não estão disponíveis neste ambiente.");
  }
  if (params.questions.length === 0) {
    throw new Error("É necessário pelo menos 1 pergunta ativa para criar uma sala.");
  }

  const pin = await findAvailableRoomPin({
    lookupRoom: lookupLiveRoom,
    maxAttempts: 12,
  });
  if (!pin) {
    throw new Error(
      "Não foi possível gerar um PIN agora. Tente de novo.",
    );
  }

  const cleanOrigin = params.origin.replace(/\/+$/, "");
  const joinUrl = params.locale
    ? `${cleanOrigin}/j/${pin}?lang=${encodeURIComponent(params.locale)}`
    : `${cleanOrigin}/j/${pin}`;
  const qrSvg = await generateLiveRoomQrSvg(joinUrl);
  const publicQuestions = toLiveRoomPublicQuestions(params.questions);
  const activeGameTitle =
    params.questions[0]?.gameTitle?.trim() || params.title.trim();
  const roomDynamic: LiveRoomDynamic =
    params.dynamic === "speed_quiz"
      ? "speed_quiz"
      : params.dynamic === "crypto_hack"
        ? "crypto_hack"
        : "classic";
  const effectivePacingMode: LiveRoomPacingMode =
    roomDynamic === "speed_quiz"
      ? "live_sync"
      : roomDynamic === "crypto_hack"
        ? "self_paced"
        : params.pacingMode;
  const effectiveCryptoConfig: CryptoHackConfig | undefined =
    roomDynamic === "crypto_hack"
      ? (params.cryptoConfig ?? { ...DEFAULT_CRYPTO_HACK_CONFIG })
      : undefined;

  const db = getFirebaseDb();
  const roomRef = doc(db, "liveRooms", pin);
  const expiresAt = Timestamp.fromMillis(Date.now() + LIVE_ROOM_TTL_MS);
  const teamCount =
    roomDynamic === "crypto_hack" ? null : parseTeamCount(params.teamCount);

  await setDoc(roomRef, {
    pin,
    ownerUid: params.ownerUid,
    sessionId: params.sessionId.trim().slice(0, 80),
    title: params.title.trim().slice(0, 180) || "AulaPlay",
    dynamic: roomDynamic,
    ...(effectiveCryptoConfig
      ? { cryptoConfigJson: JSON.stringify(effectiveCryptoConfig) }
      : {}),
    ...(params.locale ? { locale: params.locale } : {}),
    pacingMode: effectivePacingMode,
    allowCustomName: params.allowCustomName,
    // Written only when they differ from the default.
    ...(params.studentReadAloud === false ? { studentReadAloud: false } : {}),
    ...(params.studentOnlineVoice ? { studentOnlineVoice: true } : {}),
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
    ...(teamCount
      ? {
          teamCount,
          teamSizes: Array<number>(teamCount).fill(0),
          teamStandingsJson: null,
        }
      : {}),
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
    dynamic: roomDynamic,
    ...(effectiveCryptoConfig ? { cryptoConfig: effectiveCryptoConfig } : {}),
    ...(params.locale ? { locale: params.locale } : {}),
    pacingMode: effectivePacingMode,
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
    cryptoConfig?: CryptoHackConfig | null;
    distribution?: Record<OptionId, number>;
    answeredCount?: number;
    playerCount?: number;
    rankings?: GameSessionPlayerRanking[] | null;
    teamStandings?: LiveTeamStanding[];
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
  if (patch.cryptoConfig !== undefined) {
    payload.cryptoConfigJson = patch.cryptoConfig
      ? JSON.stringify(patch.cryptoConfig)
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

  if (patch.teamStandings !== undefined) {
    payload.teamStandingsJson = JSON.stringify(patch.teamStandings);
  }

  await updateDoc(roomRef, payload);
}

// Page sizes stay within the list limits of firestore.rules.
const ROOM_SUBCOLLECTIONS = [
  ["players", 200],
  ["answers", 400],
  ["secrets", 200],
  ["hackRequests", 200],
  ["events", 50],
] as const;

/**
 * Removes a room with everything in it. The room document goes last because the
 * rules check the owner through it: if anything fails the room stays and the
 * teacher can try again.
 */
export async function deleteLiveRoom(pin: string): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  const roomRef = doc(db, "liveRooms", pin);
  // Fails when offline, instead of queueing writes that never settle.
  const room = await getDocFromServer(roomRef);
  if (!room.exists()) return;
  // Stops students from writing while the room is being emptied.
  await updateLiveRoomHostState(pin, { phase: "FINISHED" });

  for (const [name, pageSize] of ROOM_SUBCOLLECTIONS) {
    const page = query(collection(db, "liveRooms", pin, name), limit(pageSize));
    for (;;) {
      const snap = await getDocsFromServer(page);
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const item of snap.docs) batch.delete(item.ref);
      await batch.commit();
    }
  }
  await deleteDoc(roomRef);
}

/**
 * Deletes the room a match came from. A newer room that reused the PIN is left
 * alone.
 */
export async function deleteMatchSourceRoom(
  ownerUid: string,
  source: { pin: string; createdAtMs: number },
): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const snap = await getDocFromServer(doc(getFirebaseDb(), "liveRooms", source.pin));
  if (!snap.exists()) return;
  const room = parseLiveRoomDoc(source.pin, snap.data() as Record<string, unknown>);
  if (room?.ownerUid !== ownerUid || room.createdAtMs !== source.createdAtMs) return;
  await deleteLiveRoom(source.pin);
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
  // Oldest first: over the limit, the students already in the room stay listed.
  const q = query(
    collection(db, "liveRooms", pin, "players"),
    orderBy("joinedAt"),
    limit(LIVE_ROOM_PLAYER_LIMIT),
  );
  return onSnapshot(
    q,
    (snap) => {
      const players: LiveRoomPlayerDoc[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          playerId:
            typeof d.playerId === "string" ? d.playerId : docSnap.id,
          nickname:
            typeof d.nickname === "string" ? d.nickname : "Aluno",
          score: typeof d.score === "number" ? d.score : 0,
          correctCount:
            typeof d.correctCount === "number" ? d.correctCount : 0,
          answeredCount:
            typeof d.answeredCount === "number" ? d.answeredCount : 0,
          streak: typeof d.streak === "number" ? d.streak : 0,
          totalResponseMs:
            typeof d.totalResponseMs === "number" ? d.totalResponseMs : 0,
          kicked: Boolean(d.kicked),
          left: Boolean(d.left),
          leftAtMs:
            d.leftAt && typeof (d.leftAt as Timestamp).toMillis === "function"
              ? (d.leftAt as Timestamp).toMillis()
              : null,
          lastFeedback: parseJsonSafe<LiveRoomPlayerFeedback | null>(
            d.lastFeedbackJson,
            null,
          ),
          passwordOptions: parseJsonSafe<string[]>(d.passwordOptionsJson, []),
          shieldActive: Boolean(d.shieldActive),
          hackFeedback: parseJsonSafe<CryptoHackPlayerFeedback | null>(
            d.hackFeedbackJson,
            null,
          ),
          joinedAtMs: mapTimestampMs(d.joinedAt),
          teamId: typeof d.teamId === "string" ? d.teamId : null,
          teamReleased: Boolean(d.teamReleased),
        };
      });
      onData(players);
    },
    (err) => {
      onError?.(err);
    },
  );
}

function parseLiveRoomAnswer(docSnap: QueryDocumentSnapshot): LiveRoomAnswerDoc {
  const d = docSnap.data() as Record<string, unknown>;
  return {
    answerId: typeof d.answerId === "string" ? d.answerId : docSnap.id,
    playerId: typeof d.playerId === "string" ? d.playerId : "",
    questionId: typeof d.questionId === "string" ? d.questionId : "",
    optionId: (d.optionId as OptionId) ?? "A",
    responseMs: typeof d.responseMs === "number" ? d.responseMs : 0,
    submittedAtMs: mapTimestampMs(d.submittedAt),
  };
}

/** Follows every answer of the room, in pages ordered by submission time. */
export function subscribeToLiveRoomAnswers(
  pin: string,
  onState: (state: LiveAnswersState) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onState({ answers: [], ready: true, synced: true });
    return () => {};
  }
  const answersRef = collection(getFirebaseDb(), "liveRooms", pin, "answers");
  return createPagedAnswerFeed<QueryDocumentSnapshot>({
    onState,
    listenPage: (cursor, onPage, onError) =>
      onSnapshot(
        query(
          answersRef,
          orderBy("submittedAt"),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(LIVE_ANSWERS_PAGE_SIZE),
        ),
        { includeMetadataChanges: true },
        (snap) =>
          onPage({
            answers: snap.docs.map(parseLiveRoomAnswer),
            lastCursor: snap.docs[snap.docs.length - 1] ?? null,
            fromServer: !snap.metadata.fromCache,
          }),
        onError,
      ),
  });
}

/**
 * Reads the answers straight from the server, all of them or only those sent
 * since `sinceMs`. Rejects when the server cannot be reached within `timeoutMs`.
 */
export async function fetchLiveRoomAnswers(
  pin: string,
  options: { sinceMs?: number | null; timeoutMs?: number } = {},
): Promise<LiveRoomAnswerDoc[]> {
  if (!isFirebaseClientConfigured()) return [];
  const { sinceMs = null, timeoutMs = 8_000 } = options;
  const answersRef = collection(getFirebaseDb(), "liveRooms", pin, "answers");

  let expired = false;
  const readAll = async (): Promise<LiveRoomAnswerDoc[]> => {
    const answers: LiveRoomAnswerDoc[] = [];
    let cursor: QueryDocumentSnapshot | null = null;
    while (!expired) {
      const snap: Awaited<ReturnType<typeof getDocsFromServer>> =
        await getDocsFromServer(
          query(
            answersRef,
            ...(sinceMs !== null
              ? [where("submittedAt", ">=", Timestamp.fromMillis(sinceMs))]
              : []),
            orderBy("submittedAt"),
            ...(cursor ? [startAfter(cursor)] : []),
            limit(LIVE_ANSWERS_PAGE_SIZE),
          ),
        );
      const docs = snap.docs as QueryDocumentSnapshot[];
      answers.push(...docs.map(parseLiveRoomAnswer));
      if (docs.length < LIVE_ANSWERS_PAGE_SIZE) break;
      cursor = docs[docs.length - 1]!;
    }
    return answers;
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readAll(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(new Error("live-room-answers-timeout"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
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
          typeof d.nickname === "string" ? d.nickname : "Aluno",
        score: typeof d.score === "number" ? d.score : 0,
        correctCount: typeof d.correctCount === "number" ? d.correctCount : 0,
        answeredCount:
          typeof d.answeredCount === "number" ? d.answeredCount : 0,
        streak: typeof d.streak === "number" ? d.streak : 0,
        totalResponseMs:
          typeof d.totalResponseMs === "number" ? d.totalResponseMs : 0,
        kicked: Boolean(d.kicked),
        left: Boolean(d.left),
        leftAtMs:
          d.leftAt && typeof (d.leftAt as Timestamp).toMillis === "function"
            ? (d.leftAt as Timestamp).toMillis()
            : null,
        lastFeedback: parseJsonSafe<LiveRoomPlayerFeedback | null>(
          d.lastFeedbackJson,
          null,
        ),
        passwordOptions: parseJsonSafe<string[]>(d.passwordOptionsJson, []),
        shieldActive: Boolean(d.shieldActive),
        hackFeedback: parseJsonSafe<CryptoHackPlayerFeedback | null>(
          d.hackFeedbackJson,
          null,
        ),
        joinedAtMs: mapTimestampMs(d.joinedAt),
        teamId: typeof d.teamId === "string" ? d.teamId : null,
        teamReleased: Boolean(d.teamReleased),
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
  passwordOptions?: string[];
  secretPassword?: string;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado.");
  }
  const db = getFirebaseDb();
  const playerRef = doc(db, "liveRooms", params.pin, "players", params.playerId);
  const existing = await getDoc(playerRef);
  if (!existing.exists()) {
    await setDoc(playerRef, {
      playerId: params.playerId,
      nickname: params.nickname.trim().slice(0, 24),
      score: 0,
      correctCount: 0,
      answeredCount: 0,
      streak: 0,
      totalResponseMs: 0,
      kicked: false,
      left: false,
      lastFeedbackJson: null,
      ...(params.passwordOptions && params.passwordOptions.length > 0
        ? { passwordOptionsJson: JSON.stringify(params.passwordOptions.slice(0, 4)) }
        : {}),
      shieldActive: false,
      hackFeedbackJson: null,
      joinedAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
  }

  if (params.secretPassword && params.secretPassword.trim()) {
    const secretRef = doc(db, "liveRooms", params.pin, "secrets", params.playerId);
    try {
      await setDoc(secretRef, {
        playerId: params.playerId,
        password: params.secretPassword.trim().slice(0, 64),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Ignore if secret was already written for this player
    }
  }
}

export async function leaveLiveRoomAsStudent(params: {
  pin: string;
  playerId: string;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado.");
  }
  const db = getFirebaseDb();
  await updateDoc(doc(db, "liveRooms", params.pin, "players", params.playerId), {
    left: true,
    leftAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  });
}

/** The server refused the answer, usually because the question had closed. */
export class AnswerRejectedError extends Error {
  constructor() {
    super("answer rejected");
    this.name = "AnswerRejectedError";
  }
}

export async function submitLiveRoomAnswer(params: {
  pin: string;
  playerId: string;
  questionId: string;
  optionId: OptionId;
  responseMs: number;
}): Promise<OptionId> {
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
    return params.optionId;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code ?? "";
    if (code !== "permission-denied" && code !== "already-exists") throw err;
    // The rules deny both a second answer and a late one. Only the first case
    // has a stored answer; a late one was never registered.
    const stored = await getDoc(answerRef);
    const storedOption = stored.exists()
      ? (stored.data() as { optionId?: OptionId }).optionId
      : undefined;
    if (!storedOption) throw new AnswerRejectedError();
    return storedOption;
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
  shieldActive?: boolean;
  hackFeedback?: CryptoHackPlayerFeedback | null;
  skipScoreUpdate?: boolean;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  const payload: Record<string, unknown> = {
    correctCount: Math.max(0, Math.round(params.correctCount)),
    answeredCount: Math.max(0, Math.round(params.answeredCount)),
    streak: Math.max(0, Math.round(params.streak)),
    totalResponseMs: Math.max(0, Math.round(params.totalResponseMs)),
    lastFeedbackJson: params.lastFeedback
      ? JSON.stringify(params.lastFeedback)
      : null,
    lastActiveAt: serverTimestamp(),
  };
  if (!params.skipScoreUpdate) {
    payload.score = Math.max(0, Math.round(params.score));
  }
  if (params.shieldActive !== undefined) {
    payload.shieldActive = params.shieldActive;
  }
  if (params.hackFeedback !== undefined) {
    payload.hackFeedbackJson = params.hackFeedback
      ? JSON.stringify(params.hackFeedback)
      : null;
  }
  await updateDoc(
    doc(db, "liveRooms", params.pin, "players", params.playerId),
    payload,
  );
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

export async function lookupLiveRoomTargetPlayerOptions(params: {
  pin: string;
  targetPlayerId: string;
}): Promise<{
  playerId: string;
  nickname: string;
  score: number;
  shieldActive: boolean;
  passwordOptions: string[];
} | null> {
  if (!isFirebaseClientConfigured()) return null;
  const db = getFirebaseDb();
  const snap = await getDoc(
    doc(db, "liveRooms", params.pin, "players", params.targetPlayerId),
  );
  if (!snap.exists()) return null;
  const d = snap.data() as Record<string, unknown>;
  if (d.kicked || d.left) return null;
  return {
    playerId: typeof d.playerId === "string" ? d.playerId : snap.id,
    nickname: typeof d.nickname === "string" ? d.nickname : "Aluno",
    score: typeof d.score === "number" ? d.score : 0,
    shieldActive: Boolean(d.shieldActive),
    passwordOptions: parseJsonSafe<string[]>(d.passwordOptionsJson, []),
  };
}

export async function fetchSingleLiveRoomAnswer(
  pin: string,
  answerId: string,
): Promise<LiveRoomAnswerDoc | null> {
  if (!isFirebaseClientConfigured() || !answerId) return null;
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, "liveRooms", pin, "answers", answerId));
  if (!snap.exists()) return null;
  const d = snap.data() as Record<string, unknown>;
  return {
    answerId: typeof d.answerId === "string" ? d.answerId : snap.id,
    playerId: typeof d.playerId === "string" ? d.playerId : "",
    questionId: typeof d.questionId === "string" ? d.questionId : "",
    optionId: (d.optionId as OptionId) ?? "A",
    responseMs: typeof d.responseMs === "number" ? d.responseMs : 0,
    submittedAtMs: mapTimestampMs(d.submittedAt),
  };
}

export async function submitCryptoHackRequest(params: {
  pin: string;
  requestId?: string;
  attackerId: string;
  questionId: string;
  attackerNickname: string;
  kind: "terminal_reward" | "hack_attempt";
  terminalIndex: number;
  rewardType?: CryptoHackTerminalRewardType;
  deltaPoints?: number | null;
  targetId?: string | null;
  guessedPassword?: string | null;
}): Promise<void> {
  if (!isFirebaseClientConfigured()) {
    throw new Error("Firebase não configurado.");
  }
  const db = getFirebaseDb();
  const questionId = params.questionId.trim().slice(0, 80);
  const requestId = (
    params.requestId ?? `${params.attackerId}_${questionId}`
  ).slice(0, 150);
  await setDoc(doc(db, "liveRooms", params.pin, "hackRequests", requestId), {
    requestId,
    attackerId: params.attackerId,
    questionId,
    attackerNickname: params.attackerNickname.trim().slice(0, 40) || "Aluno",
    kind: params.kind,
    terminalIndex: Math.max(0, Math.min(2, Math.round(params.terminalIndex))),
    rewardType: params.rewardType ?? null,
    deltaPoints:
      typeof params.deltaPoints === "number"
        ? Math.max(0, Math.round(params.deltaPoints))
        : null,
    targetId: params.targetId ?? null,
    guessedPassword: params.guessedPassword
      ? params.guessedPassword.trim().slice(0, 64)
      : null,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCryptoHackRequest(
  pin: string,
  requestId: string,
): Promise<void> {
  if (!isFirebaseClientConfigured() || !requestId) return;
  const db = getFirebaseDb();
  await deleteDoc(doc(db, "liveRooms", pin, "hackRequests", requestId));
}

export function subscribeToCryptoHackRequests(
  pin: string,
  onData: (requests: CryptoHackRequestDoc[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData([]);
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(collection(db, "liveRooms", pin, "hackRequests"), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const requests: CryptoHackRequestDoc[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const reqId = typeof d.requestId === "string" ? d.requestId : docSnap.id;
        const attackerId = typeof d.attackerId === "string" ? d.attackerId : "";
        const inferredQuestionId =
          attackerId && reqId.startsWith(`${attackerId}_`)
            ? reqId.slice(attackerId.length + 1)
            : "";
        return {
          requestId: reqId,
          attackerId,
          questionId:
            typeof d.questionId === "string" && d.questionId
              ? d.questionId
              : inferredQuestionId,
          attackerNickname:
            typeof d.attackerNickname === "string"
              ? d.attackerNickname
              : "Aluno",
          kind:
            d.kind === "hack_attempt" ? "hack_attempt" : "terminal_reward",
          terminalIndex:
            typeof d.terminalIndex === "number" ? d.terminalIndex : 0,
          rewardType:
            typeof d.rewardType === "string"
              ? (d.rewardType as CryptoHackTerminalRewardType)
              : undefined,
          deltaPoints:
            typeof d.deltaPoints === "number" ? d.deltaPoints : null,
          targetId: typeof d.targetId === "string" ? d.targetId : null,
          guessedPassword:
            typeof d.guessedPassword === "string" ? d.guessedPassword : null,
          createdAtMs: mapTimestampMs(d.createdAt),
        };
      });
      requests.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(requests);
    },
    (err) => onError?.(err),
  );
}

export function subscribeToCryptoSecrets(
  pin: string,
  onData: (secretsByPlayerId: Map<string, string>) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData(new Map());
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(collection(db, "liveRooms", pin, "secrets"), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const map = new Map<string, string>();
      for (const docSnap of snap.docs) {
        const d = docSnap.data() as Record<string, unknown>;
        if (typeof d.password === "string" && d.password.trim()) {
          map.set(docSnap.id, d.password.trim());
        }
      }
      onData(map);
    },
    (err) => onError?.(err),
  );
}

export function subscribeToCryptoEvents(
  pin: string,
  onData: (events: CryptoHackEvent[]) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!isFirebaseClientConfigured()) {
    onData([]);
    return () => {};
  }
  const db = getFirebaseDb();
  const q = query(
    collection(db, "liveRooms", pin, "events"),
    orderBy("createdAt", "desc"),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const events: CryptoHackEvent[] = snap.docs.map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          eventId: typeof d.eventId === "string" ? d.eventId : docSnap.id,
          type: (typeof d.type === "string"
            ? d.type
            : "terminal_win") as CryptoHackEventType,
          actorId: typeof d.actorId === "string" ? d.actorId : "",
          actorNickname:
            typeof d.actorNickname === "string"
              ? d.actorNickname
              : "Aluno",
          targetId: typeof d.targetId === "string" ? d.targetId : null,
          targetNickname:
            typeof d.targetNickname === "string" ? d.targetNickname : null,
          amount: typeof d.amount === "number" ? d.amount : 0,
          blocked: Boolean(d.blocked),
          message: typeof d.message === "string" ? d.message : "",
          createdAtMs: mapTimestampMs(d.createdAt),
        };
      });
      onData(events);
    },
    (err) => onError?.(err),
  );
}

export async function commitCryptoResolutionBatch(params: {
  pin: string;
  requestId: string;
  attackerUpdate: {
    playerId: string;
    score: number;
    shieldActive?: boolean;
    hackFeedback: CryptoHackPlayerFeedback;
  };
  targetUpdate?: {
    playerId: string;
    score: number;
    shieldActive: boolean;
    hackFeedback?: CryptoHackPlayerFeedback | null;
  };
  event?: {
    eventId: string;
    type: CryptoHackEventType;
    actorId: string;
    actorNickname: string;
    targetId?: string | null;
    targetNickname?: string | null;
    amount: number;
    blocked: boolean;
    message: string;
  };
}): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  const db = getFirebaseDb();
  const batch = writeBatch(db);

  const attackerRef = doc(
    db,
    "liveRooms",
    params.pin,
    "players",
    params.attackerUpdate.playerId,
  );
  const attackerPatch: Record<string, unknown> = {
    score: Math.max(0, Math.round(params.attackerUpdate.score)),
    hackFeedbackJson: JSON.stringify(params.attackerUpdate.hackFeedback),
    lastActiveAt: serverTimestamp(),
  };
  if (params.attackerUpdate.shieldActive !== undefined) {
    attackerPatch.shieldActive = params.attackerUpdate.shieldActive;
  }
  batch.update(attackerRef, attackerPatch);

  if (params.targetUpdate) {
    const targetRef = doc(
      db,
      "liveRooms",
      params.pin,
      "players",
      params.targetUpdate.playerId,
    );
    const targetPatch: Record<string, unknown> = {
      score: Math.max(0, Math.round(params.targetUpdate.score)),
      shieldActive: params.targetUpdate.shieldActive,
      lastActiveAt: serverTimestamp(),
    };
    if (params.targetUpdate.hackFeedback !== undefined) {
      targetPatch.hackFeedbackJson = params.targetUpdate.hackFeedback
        ? JSON.stringify(params.targetUpdate.hackFeedback)
        : null;
    }
    batch.update(targetRef, targetPatch);
  }

  if (params.event) {
    const eventId = params.event.eventId
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 80);
    batch.set(doc(db, "liveRooms", params.pin, "events", eventId), {
      eventId,
      type: params.event.type,
      actorId: params.event.actorId,
      actorNickname: params.event.actorNickname.slice(0, 40),
      targetId: params.event.targetId ?? null,
      targetNickname: params.event.targetNickname
        ? params.event.targetNickname.slice(0, 40)
        : null,
      amount: Math.max(0, Math.round(params.event.amount)),
      blocked: params.event.blocked,
      message: params.event.message.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  }

  batch.delete(
    doc(db, "liveRooms", params.pin, "hackRequests", params.requestId),
  );

  await batch.commit();
}

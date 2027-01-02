import { pickDeckLanguages } from "./content-language";
import {
  GameSessionSummarySchema,
  type CanonicalLessonSource,
  type GameQuestion,
  type GameSessionSummary,
  type OptionId,
  type OriginalAuthor,
  type PublicGameSession,
  type TimeLimitSeconds,
  type ContentLanguage,
} from "@lousa-viva/contracts/schemas";
import {
  MAX_QUESTIONS_PER_GAME,
  addOption,
  convertQuestionType,
  getQuestionIssues,
  normalizeQuestionType,
  removeOption,
  trueFalseOptions,
} from "./question-rules";

export type GameMode = "teams_board" | "qr_live";
export type GameDynamic =
  | "team_battle"
  | "classic"
  | "collective_challenge"
  | "tug_of_war"
  | "memory_game"
  | "gameshow_quiz"
  | "open_the_box"
  | "anagram"
  | "speed_quiz"
  | "speaking_cards"
  | "unjumble"
  | "flash_cards"
  | "spin_the_wheel"
  | "crypto_hack";
export type AnswerTurnMode = "simultaneous" | "turn_based";
export type MatchPhase =
  | "LOBBY"
  | "QUESTION_ACTIVE"
  | "REVEAL_ANSWER"
  | "SCOREBOARD"
  | "FINISHED";

export type TugOfWarLastOutcome = "pull" | "both_wrong" | "timeout" | null;

export interface TugOfWarState {
  position: number;
  targetPulls: number;
  lockedTeamIds: string[];
  lastWinnerTeamId: string | null;
  lastOutcome: TugOfWarLastOutcome;
}

export const TUG_OF_WAR_TARGET_OPTIONS = [3, 5, 8] as const;

// ---------------------------------------------------------------------------
// Memory Game types
// ---------------------------------------------------------------------------

export type MemoryCardFace = "question" | "answer";

export interface MemoryCard {
  /** Unique card id within the board */
  id: string;
  /** Links the question-card to its answer-card */
  pairId: string;
  face: MemoryCardFace;
  /** The text shown when the card is flipped (prompt or correct option text) */
  text: string;
  isFlipped: boolean;
  isMatched: boolean;
}

export interface MemoryBoardState {
  cards: MemoryCard[];
  /** IDs of the 1-2 cards currently face-up and not yet matched */
  flippedCardIds: string[];
  /** pairIds of successfully matched pairs */
  matchedPairIds: string[];
  /** Index into state.teams for whose turn it is (teams mode) */
  currentTeamIndex: number;
  /** Whether we are in the brief "show mismatch" delay */
  hidePending: boolean;
}

export const MEMORY_GAME_PAIR_OPTIONS = [4, 6, 8] as const;
export type MemoryGamePairs = (typeof MEMORY_GAME_PAIR_OPTIONS)[number];

// ---------------------------------------------------------------------------
// Gameshow Quiz types
// ---------------------------------------------------------------------------

export type GameshowBonusEffect =
  | "plus_300"
  | "plus_500"
  | "double_next"
  | "zero";

export interface GameshowBonusCard {
  id: string;
  label: string;
  effect: GameshowBonusEffect;
  revealed: boolean;
}

export interface GameshowState {
  bonusInterval: number;
  pendingBonusRound: boolean;
  bonusCards: GameshowBonusCard[];
  multiplierByTeamId: Record<string, number>;
  extraTimeUsedByTeamId: Record<string, boolean>;
  bonusTeamId: string | null;
  pickedCardId: string | null;
  bonusRoundsCompleted: number;
  bonusPointsAwarded: number;
}

export const GAMESHOW_BONUS_INTERVAL_OPTIONS = [3, 5] as const;
export type GameshowBonusInterval =
  (typeof GAMESHOW_BONUS_INTERVAL_OPTIONS)[number];

// ---------------------------------------------------------------------------
// Abrir a Caixa (open_the_box) types
// ---------------------------------------------------------------------------

export type OpenBoxBonusType = "none" | "plus_200" | "double";

export interface OpenBoxEntry {
  /** Number shown on the closed box (1..N) */
  boxNumber: number;
  /** Active question revealed when the box is opened */
  questionId: string;
  /** Surprise modifier attached to this box */
  bonusType: OpenBoxBonusType;
  opened: boolean;
  answeredCorrectly?: boolean;
}

export interface OpenBoxBoardState {
  boxes: OpenBoxEntry[];
  /** Box currently revealed (question being answered), null while picking */
  activeBoxNumber: number | null;
  /** Index into state.teams for whose turn picks the next box */
  currentTeamIndex: number;
}

/** Maximum boxes rendered on the board (surprise boxes included) */
export const OPEN_BOX_MAX_BOXES = 20;

// ---------------------------------------------------------------------------
// Anagram types
// ---------------------------------------------------------------------------

export const ANAGRAM_MAX_RECOMMENDED_CHARS = 28;

export interface AnagramTile {
  tileId: string;
  char: string;
  used: boolean;
}

export interface AnagramState {
  targetText: string;
  tiles: AnagramTile[];
  placedTileIds: string[];
  lockedSlotIndices: number[];
  hintsUsed: number;
  attempts: number;
  lastAttemptWrong: boolean;
  hintAllowed: boolean;
}

export const WHEEL_MAX_SLICES = 16;
export const WHEEL_SPIN_COUNT_OPTIONS: ReadonlyArray<number | null> = [
  null,
  5,
  10,
  15,
];

export interface WheelState {
  initialQuestionIds: string[];
  remainingQuestionIds: string[];
  selectedQuestionId: string | null;
  removeAfterSpin: boolean;
  spinning: boolean;
  rotationDeg: number;
  currentTeamIndex: number;
  spinsCompleted: number;
  maxSpins: number | null;
}

export interface FlashCardsUndoSnapshot {
  queueQuestionIds: string[];
  masteredQuestionIds: string[];
  reviewCounts: Record<string, number>;
  questionRecords: QuestionOutcomeRecord[];
}

export interface FlashCardsState {
  queueQuestionIds: string[];
  masteredQuestionIds: string[];
  reviewCounts: Record<string, number>;
  isFlipped: boolean;
  flippedOnceOnCurrent: boolean;
  invertSides: boolean;
  undoStack: FlashCardsUndoSnapshot[];
}

export interface UnjumbleToken {
  tokenId: string;
  text: string;
  used: boolean;
}

export interface UnjumbleState {
  targetSentence: string;
  tokens: UnjumbleToken[];
  placedTokenIds: string[];
  lockedSlotIndices: number[];
  hintsUsed: number;
  attempts: number;
  lastError: boolean;
  hintAllowed: boolean;
  autoCheck: boolean;
}

export const SPEAKING_TIMER_OPTIONS: ReadonlyArray<number | null> = [
  null,
  15,
  30,
  45,
  60,
];

export interface SpeakingCardsState {
  deckOrder: string[];
  currentIndex: number;
  dealtCount: number;
  cardFlipped: boolean;
  spokenQuestionIds: string[];
  returnedQuestionIds: string[];
  useTimer: boolean;
  timerSeconds: number;
  timerExpired: boolean;
}

export interface TeamPreset {
  id: string;
  name: string;
  color: string;
}

export const TEAM_PRESETS: readonly TeamPreset[] = [
  { id: "team_1", name: "Equipe Azul", color: "#0369A1" },
  { id: "team_2", name: "Equipe Verde", color: "#4D7C0F" },
  { id: "team_3", name: "Equipe Laranja", color: "#C2410C" },
  { id: "team_4", name: "Equipe Magenta", color: "#BE185D" },
  { id: "team_5", name: "Equipe Roxa", color: "#7C3AED" },
  { id: "team_6", name: "Equipe Índigo", color: "#312E81" },
];

export interface TeamState {
  id: string;
  name: string;
  color: string;
  score: number;
  correctCount: number;
  streak: number;
  used5050: boolean;
  used2x: boolean;
}

export interface EditableDeckQuestion extends GameQuestion {
  enabled: boolean;
  /** The teacher has not marked the right answer yet; `correctOptionId` is a placeholder. */
  missingAnswer?: boolean;
}

export interface QuestionOutcomeRecord {
  questionId: string;
  prompt: string;
  correctOptionId: OptionId;
  explanation?: string;
  bnccCode?: string;
  totalAnswers: number;
  correctAnswers: number;
  optionCounts?: Partial<Record<OptionId, number>>;
}

function buildOptionCountsFromValues(
  chosenOptions: Iterable<OptionId | undefined>,
): Partial<Record<OptionId, number>> | undefined {
  const counts: Partial<Record<OptionId, number>> = {};
  let hasAny = false;
  for (const opt of chosenOptions) {
    if (!opt) continue;
    counts[opt] = (counts[opt] ?? 0) + 1;
    hasAny = true;
  }
  return hasAny ? counts : undefined;
}

function mergeOptionCounts(
  base: Partial<Record<OptionId, number>> | undefined,
  extra: Partial<Record<OptionId, number>> | undefined,
): Partial<Record<OptionId, number>> | undefined {
  if (!base && !extra) return undefined;
  const merged: Partial<Record<OptionId, number>> = { ...base };
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (typeof value === "number" && value > 0) {
        const optId = key as OptionId;
        merged[optId] = (merged[optId] ?? 0) + value;
      }
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

export interface MatchState {
  sessionId: string;
  /** Set once when the game finishes; cleared when it goes back to the lobby. */
  matchId?: string;
  /** Never sent to students. */
  classGroup?: string;
  /** Account that edited or created this game on this device; null when signed out. */
  ownerUid?: string | null;
  /** True while there are edits that were not saved to an account. */
  edited?: boolean;
  deckId: string;
  lessonId: string;
  lessonTitle: string;
  subject?: string;
  grade?: string;
  language?: ContentLanguage;
  optionsLanguage?: ContentLanguage;
  bnccCodes: string[];
  originalAuthor?: OriginalAuthor;
  source: CanonicalLessonSource;
  returnUrl?: string;
  mode: GameMode;
  dynamic: GameDynamic;
  turnMode: AnswerTurnMode;
  phase: MatchPhase;
  teams: TeamState[];
  questions: EditableDeckQuestion[];
  currentQuestionIndex: number;
  activeTeamId: string;
  selections: Record<string, OptionId>;
  eliminatedOptionIds: OptionId[];
  doublePointsTeamIds: string[];
  timeLeftSeconds: number;
  paused: boolean;
  startedAtMs: number | null;
  questionRecords: QuestionOutcomeRecord[];
  tugOfWar: TugOfWarState;
  /** Present only when dynamic === "memory_game" */
  memoryBoard: MemoryBoardState | null;
  /** Number of pairs to use in memory_game (default 6) */
  memoryPairs: MemoryGamePairs;
  /** State for Gameshow Quiz bonus rounds, multipliers, and extra time */
  gameshow: GameshowState;
  /** Present only when dynamic === "open_the_box" */
  openBoxBoard: OpenBoxBoardState | null;
  /** Whether surprise boxes (+200 / 2x) are included (lobby toggle) */
  openBoxBonusEnabled: boolean;
  /** Present only when dynamic === "anagram" */
  anagramState: AnagramState | null;
  /** Whether the Dica button is enabled in anagram (lobby toggle) */
  anagramHintAllowed: boolean;
  /** Present only when dynamic === "speaking_cards" */
  speakingState: SpeakingCardsState | null;
  /** Whether speaking_cards shuffles the deck on start (lobby toggle) */
  speakingShuffleEnabled: boolean;
  /** Optional speech timer in seconds (null = no timer) */
  speakingTimerSeconds: number | null;
  /** Present only when dynamic === "unjumble" */
  unjumbleState: UnjumbleState | null;
  /** Whether the Dica button is enabled in unjumble (lobby toggle) */
  unjumbleHintAllowed: boolean;
  /** Whether completing all unjumble slots auto-checks immediately (lobby toggle) */
  unjumbleAutoCheck: boolean;
  /** Present only when dynamic === "flash_cards" */
  flashCardsState: FlashCardsState | null;
  /** Whether flash_cards shuffles cards on start (lobby toggle) */
  flashCardsShuffleEnabled: boolean;
  /** Whether flash_cards swaps front and back sides (lobby toggle) */
  flashCardsInvertSides: boolean;
  /** Present only when dynamic === "spin_the_wheel" */
  wheelState: WheelState | null;
  /** Whether spun slices are removed after answering (lobby toggle) */
  wheelRemoveAfterSpin: boolean;
  /** Optional cap on spins when wheelRemoveAfterSpin is false (null = deck size) */
  wheelMaxSpins: number | null;
}

export type GameAction =
  | { type: "SET_DYNAMIC"; dynamic: GameDynamic }
  | { type: "SET_TURN_MODE"; turnMode: AnswerTurnMode }
  | { type: "SET_TEAM_COUNT"; count: number }
  | { type: "SET_TUG_OF_WAR_TARGET"; targetPulls: number }
  | { type: "UPDATE_TEAM"; teamId: string; name: string; color: string }
  | { type: "TOGGLE_QUESTION_ENABLED"; questionId: string }
  | {
      type: "UPDATE_QUESTION";
      questionId: string;
      patch: Partial<
        Pick<
          GameQuestion,
          | "prompt"
          | "options"
          | "correctOptionId"
          | "timeLimitSeconds"
          | "explanation"
          | "targetAnswer"
          | "bnccCode"
          | "imageUrl"
          | "imageAlt"
        >
      >;
    }
  | {
      type: "ADD_QUESTION";
      question?: Partial<GameQuestion>;
      /** Language of the fixed True/False options. */
      locale?: string;
    }
  | {
      type: "CONVERT_QUESTION_TYPE";
      questionId: string;
      to: GameQuestion["type"];
      locale?: string;
    }
  | { type: "ADD_OPTION"; questionId: string }
  | { type: "REMOVE_OPTION"; questionId: string; optionId: OptionId }
  | { type: "DUPLICATE_QUESTION"; questionId: string }
  | { type: "DELETE_QUESTION"; questionId: string }
  | {
      type: "MOVE_QUESTION";
      questionId: string;
      direction: "up" | "down";
    }
  | {
      type: "APPLY_TIME_TO_ALL";
      timeLimitSeconds: TimeLimitSeconds;
    }
  | {
      type: "UPDATE_METADATA";
      title?: string;
      subject?: string;
      grade?: string;
    }
  | { type: "SHUFFLE_QUESTIONS"; seedRandom?: () => number }
  | {
      type: "REPLACE_TRANSLATED_DECK";
      title: string;
      questions: readonly GameQuestion[];
      language?: ContentLanguage;
    }
  | {
      type: "SET_DECK_LANGUAGE";
      language: ContentLanguage;
      optionsLanguage?: ContentLanguage;
    }
  | { type: "START_GAME"; nowMs?: number }
  | { type: "SET_ACTIVE_TEAM"; teamId: string }
  | { type: "PICK_RANDOM_TEAM"; seedRandom?: () => number }
  | { type: "SELECT_TEAM_OPTION"; teamId: string; optionId: OptionId }
  | { type: "TUG_OF_WAR_ANSWER"; teamId: string; optionId: OptionId }
  | { type: "CLEAR_SELECTION"; teamId?: string }
  | { type: "ADD_TIME"; seconds?: number }
  | { type: "ACTIVATE_WILDCARD_5050"; teamId: string }
  | { type: "ACTIVATE_WILDCARD_2X"; teamId: string }
  | { type: "ACTIVATE_WILDCARD_EXTRA_TIME"; teamId: string; seconds?: number }
  | { type: "TOGGLE_PAUSE" }
  | { type: "TICK_TIMER" }
  | { type: "REVEAL_ANSWER" }
  | { type: "ADVANCE_STEP" }
  | { type: "FINISH_GAME" }
  | { type: "SET_MEMORY_PAIRS"; pairs: MemoryGamePairs }
  | { type: "MEMORY_FLIP_CARD"; cardId: string }
  | { type: "MEMORY_HIDE_CARDS" }
  | { type: "SET_GAMESHOW_BONUS_INTERVAL"; bonusInterval: number }
  | {
      type: "GAMESHOW_PICK_BONUS";
      cardId: string;
      teamId?: string;
    }
  | { type: "SET_OPEN_BOX_BONUS"; enabled: boolean }
  | { type: "OPEN_BOX_SELECT"; boxNumber: number }
  | { type: "SET_ANAGRAM_HINT_ALLOWED"; allowed: boolean }
  | { type: "ANAGRAM_PICK_TILE"; tileId: string }
  | { type: "ANAGRAM_REMOVE_TILE"; slotIndex: number }
  | { type: "ANAGRAM_CLEAR" }
  | { type: "ANAGRAM_HINT" }
  | { type: "ANAGRAM_CHECK" }
  | { type: "ANAGRAM_SUBMIT" }
  | {
      type: "SET_SPEAKING_OPTIONS";
      shuffleEnabled?: boolean;
      timerSeconds?: number | null;
    }
  | { type: "SPEAKING_DEAL_NEXT" }
  | { type: "SPEAKING_RETURN_CARD" }
  | { type: "SPEAKING_TOGGLE_HINT" }
  | {
      type: "SPEAKING_MARK_RESULT";
      outcome?: "correct" | "pass" | "done";
    }
  | { type: "SPEAKING_SHUFFLE"; seedRandom?: () => number }
  | {
      type: "SET_UNJUMBLE_OPTIONS";
      hintAllowed?: boolean;
      autoCheck?: boolean;
    }
  | { type: "UNJUMBLE_PICK_TOKEN"; tokenId: string }
  | { type: "UNJUMBLE_REMOVE_TOKEN"; slotIndex: number }
  | { type: "UNJUMBLE_CLEAR" }
  | { type: "UNJUMBLE_HINT" }
  | { type: "UNJUMBLE_CHECK" }
  | {
      type: "SET_FLASHCARDS_OPTIONS";
      shuffleEnabled?: boolean;
      invertSides?: boolean;
    }
  | { type: "FLASHCARD_FLIP" }
  | { type: "FLASHCARD_MARK_KNOWN" }
  | { type: "FLASHCARD_MARK_REVIEW" }
  | { type: "FLASHCARD_UNDO" }
  | {
      type: "SET_WHEEL_OPTIONS";
      removeAfterSpin?: boolean;
      maxSpins?: number | null;
    }
  | { type: "WHEEL_SPIN_START"; seedRandom?: () => number }
  | { type: "WHEEL_SPIN_COMPLETE" };

function buildTeamList(
  count: number,
  existingTeams: TeamState[] = [],
  minCount = 2,
): TeamState[] {
  const clamped = Math.max(minCount, Math.min(6, count));
  return Array.from({ length: clamped }, (_, idx) => {
    const existing = existingTeams[idx];
    const preset = TEAM_PRESETS[idx]!;
    if (existing) {
      return existing;
    }
    return {
      id: preset.id,
      name: preset.name,
      color: preset.color,
      score: 0,
      correctCount: 0,
      streak: 0,
      used5050: false,
      used2x: false,
    };
  });
}

export function resolveDefaultMemoryPairs(
  activeQuestionCount: number,
): MemoryGamePairs {
  if (activeQuestionCount >= 8) {
    return 8;
  }
  if (activeQuestionCount >= 6) {
    return 6;
  }
  return 4;
}

export function resolveDefaultTargetPulls(activeQuestionCount: number): number {
  if (activeQuestionCount >= 5) {
    return 5;
  }
  if (activeQuestionCount >= 3) {
    return 3;
  }
  return Math.max(1, activeQuestionCount);
}

export function getTugOfWarState(state: MatchState): TugOfWarState {
  if (state.tugOfWar) {
    return state.tugOfWar;
  }
  const activeCount = getPlayableQuestions(state).length;
  return {
    position: 0,
    targetPulls: resolveDefaultTargetPulls(activeCount),
    lockedTeamIds: [],
    lastWinnerTeamId: null,
    lastOutcome: null,
  };
}

export function createDefaultGameshowState(
  bonusInterval = 3,
): GameshowState {
  return {
    bonusInterval: bonusInterval === 5 ? 5 : 3,
    pendingBonusRound: false,
    bonusCards: [],
    multiplierByTeamId: {},
    extraTimeUsedByTeamId: {},
    bonusTeamId: null,
    pickedCardId: null,
    bonusRoundsCompleted: 0,
    bonusPointsAwarded: 0,
  };
}

export function getGameshowState(state: MatchState): GameshowState {
  if (state.gameshow) {
    return {
      ...createDefaultGameshowState(state.gameshow.bonusInterval),
      ...state.gameshow,
    };
  }
  return createDefaultGameshowState(3);
}

const GAMESHOW_BONUS_CARD_POOL: ReadonlyArray<{
  effect: GameshowBonusEffect;
  label: string;
}> = [
  { effect: "plus_300", label: "+300 Pontos" },
  { effect: "plus_500", label: "+500 Pontos" },
  { effect: "double_next", label: "2x na Próxima" },
  { effect: "zero", label: "Tente de Novo" },
];

export function buildGameshowBonusCards(
  rand: () => number = Math.random,
): GameshowBonusCard[] {
  const picked = shuffleArray([...GAMESHOW_BONUS_CARD_POOL], rand).slice(0, 3);
  return picked.map((entry, idx) => ({
    id: `bonus_card_${idx + 1}`,
    label: entry.label,
    effect: entry.effect,
    revealed: false,
  }));
}

function resolveGameshowBonusTeamId(state: MatchState): string | null {
  if (state.teams.length === 0) return null;
  if (state.teams.length === 1) return state.teams[0]!.id;
  if (state.turnMode === "turn_based") {
    const active = state.teams.find((t) => t.id === state.activeTeamId);
    return active?.id ?? state.teams[0]!.id;
  }
  const minScore = Math.min(...state.teams.map((t) => t.score));
  const lowestTeams = state.teams.filter((t) => t.score === minScore);
  const gs = getGameshowState(state);
  const idx = gs.bonusRoundsCompleted % lowestTeams.length;
  return lowestTeams[idx]?.id ?? state.teams[0]!.id;
}

export function resolveAnagramTargetText(
  question: Pick<GameQuestion, "options" | "correctOptionId"> & {
    targetAnswer?: string;
  },
): string {
  if (question.targetAnswer?.trim()) {
    return question.targetAnswer.trim().replace(/\s+/g, " ");
  }
  const correctOpt = question.options.find(
    (opt) => opt.id === question.correctOptionId,
  );
  return (correctOpt?.text ?? question.correctOptionId)
    .trim()
    .replace(/\s+/g, " ");
}

export function extractAnagramWords(targetText: string): string[] {
  const normalized = targetText.trim().replace(/\s+/g, " ");
  if (!normalized) return [];
  const words = normalized
    .split(" ")
    .map((word) => {
      const matches = word.match(/[\p{L}\p{N}]/gu);
      return matches ? matches.join("") : "";
    })
    .filter((w) => w.length > 0);
  if (words.length > 0) {
    return words;
  }
  return [normalized.replace(/\s+/g, "")].filter((w) => w.length > 0);
}

export function extractAnagramChars(targetText: string): string[] {
  return extractAnagramWords(targetText).flatMap((word) => Array.from(word));
}

export function normalizeAnagramCharForKey(ch: string): string {
  return ch
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

export function scrambleAnagramTiles(
  chars: readonly string[],
  rand: () => number = Math.random,
): AnagramTile[] {
  const tiles: AnagramTile[] = chars.map((char, idx) => ({
    tileId: `tile_${idx}`,
    char,
    used: false,
  }));
  const uniqueChars = new Set(chars.map((c) => c.toUpperCase()));
  if (uniqueChars.size < 2 || tiles.length < 2) {
    return tiles;
  }

  const originalUpper = chars.join("").toUpperCase();
  let shuffled = shuffleArray([...tiles], rand);
  let tries = 0;
  while (
    shuffled.map((t) => t.char).join("").toUpperCase() === originalUpper &&
    tries < 12
  ) {
    shuffled = shuffleArray([...tiles], rand);
    tries += 1;
  }

  if (shuffled.map((t) => t.char).join("").toUpperCase() === originalUpper) {
    const swapIdx = shuffled.findIndex(
      (t) => t.char.toUpperCase() !== shuffled[0]!.char.toUpperCase(),
    );
    if (swapIdx > 0) {
      const tmp = shuffled[0]!;
      shuffled[0] = shuffled[swapIdx]!;
      shuffled[swapIdx] = tmp;
    }
  }

  return shuffled;
}

export function buildAnagramState(
  question: Pick<GameQuestion, "options" | "correctOptionId"> & {
    targetAnswer?: string;
  },
  hintAllowed: boolean = true,
  rand: () => number = Math.random,
): AnagramState {
  const targetText = resolveAnagramTargetText(question);
  const chars = extractAnagramChars(targetText);
  return {
    targetText,
    tiles: scrambleAnagramTiles(chars, rand),
    placedTileIds: [],
    lockedSlotIndices: [],
    hintsUsed: 0,
    attempts: 0,
    lastAttemptWrong: false,
    hintAllowed,
  };
}

export function getAnagramState(state: MatchState): AnagramState | null {
  return state.anagramState ?? null;
}

function evaluateAnagramSubmission(state: MatchState): MatchState {
  const anag = state.anagramState;
  const question = getCurrentQuestion(state);
  if (
    state.dynamic !== "anagram" ||
    state.phase !== "QUESTION_ACTIVE" ||
    !anag ||
    !question
  ) {
    return state;
  }

  const targetChars = extractAnagramChars(anag.targetText);
  if (anag.placedTileIds.length < targetChars.length) {
    return state;
  }

  const tileById = new Map(anag.tiles.map((t) => [t.tileId, t]));
  const assembled = anag.placedTileIds
    .map((id) => tileById.get(id)?.char ?? "")
    .join("");
  const targetJoined = targetChars.join("");

  if (assembled.toUpperCase() === targetJoined.toUpperCase()) {
    const speedBonus =
      question.timeLimitSeconds > 0
        ? Math.round((state.timeLeftSeconds / question.timeLimitSeconds) * 250)
        : 0;
    const hintPenalty = anag.hintsUsed * 100;
    const earned = Math.max(100, question.points + speedBonus - hintPenalty);

    const updatedTeams = state.teams.map((team) =>
      team.id === state.activeTeamId
        ? {
            ...team,
            score: team.score + earned,
            correctCount: team.correctCount + 1,
            streak: team.streak + 1,
          }
        : team,
    );

    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: anag.attempts + 1,
      correctAnswers: 1,
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: updatedTeams,
      anagramState: {
        ...anag,
        lastAttemptWrong: false,
      },
      questionRecords: [...state.questionRecords, record],
    };
  }

  const lockedSet = new Set(anag.lockedSlotIndices);
  const keptTileIds: string[] = [];
  const keptLockedIndices: number[] = [];
  for (let i = 0; i < anag.placedTileIds.length; i += 1) {
    if (lockedSet.has(i) && keptTileIds.length === i) {
      keptTileIds.push(anag.placedTileIds[i]!);
      keptLockedIndices.push(i);
    }
  }
  const keptTileSet = new Set(keptTileIds);

  return {
    ...state,
    anagramState: {
      ...anag,
      tiles: anag.tiles.map((t) => ({
        ...t,
        used: keptTileSet.has(t.tileId),
      })),
      placedTileIds: keptTileIds,
      lockedSlotIndices: keptLockedIndices,
      attempts: anag.attempts + 1,
      lastAttemptWrong: true,
    },
  };
}

export function buildSpeakingState(
  questions: readonly EditableDeckQuestion[],
  shuffleEnabled: boolean = true,
  timerSeconds: number | null = null,
  rand: () => number = Math.random,
): SpeakingCardsState {
  const activeIds = questions.filter((q) => q.enabled).map((q) => q.id);
  const deckOrder = shuffleEnabled
    ? shuffleArray(activeIds, rand)
    : [...activeIds];
  const hasTimer = timerSeconds !== null && timerSeconds > 0;
  return {
    deckOrder,
    currentIndex: 0,
    dealtCount: 0,
    cardFlipped: false,
    spokenQuestionIds: [],
    returnedQuestionIds: [],
    useTimer: hasTimer,
    timerSeconds: hasTimer ? timerSeconds : 30,
    timerExpired: false,
  };
}

export function getSpeakingState(
  state: MatchState,
): SpeakingCardsState | null {
  return state.speakingState ?? null;
}

function advanceSpeakingCard(
  state: MatchState,
  outcome: "correct" | "pass" | "done",
): MatchState {
  const sp = state.speakingState;
  if (
    state.dynamic !== "speaking_cards" ||
    state.phase !== "QUESTION_ACTIVE" ||
    !sp
  ) {
    return state;
  }

  const active = getPlayableQuestions(state);
  const currentCardId = sp.deckOrder[sp.currentIndex];
  const question =
    (currentCardId
      ? active.find((q) => q.id === currentCardId)
      : undefined) ?? getCurrentQuestion(state);

  if (!currentCardId || !question) {
    return { ...state, phase: "FINISHED", paused: false };
  }

  const isTeamScoring = state.teams.length > 1 && outcome !== "done";
  const wasCorrect = outcome !== "pass";

  let updatedTeams = state.teams;
  let nextActiveTeamId = state.activeTeamId;

  if (isTeamScoring) {
    const activeIdx = Math.max(
      0,
      state.teams.findIndex((t) => t.id === state.activeTeamId),
    );
    updatedTeams = state.teams.map((team) => {
      if (team.id !== state.activeTeamId) return team;
      if (outcome === "correct") {
        return {
          ...team,
          score: team.score + question.points,
          correctCount: team.correctCount + 1,
          streak: team.streak + 1,
        };
      }
      return { ...team, streak: 0 };
    });
    nextActiveTeamId =
      state.teams[(activeIdx + 1) % state.teams.length]?.id ??
      state.activeTeamId;
  }

  const nextRecords = upsertMemoryQuestionRecord(
    state.questionRecords,
    state.questions,
    question.id,
    wasCorrect,
  );

  const nextSpoken = sp.spokenQuestionIds.includes(currentCardId)
    ? sp.spokenQuestionIds
    : [...sp.spokenQuestionIds, currentCardId];
  const nextIndex = sp.currentIndex + 1;
  const nextDealt = sp.dealtCount + 1;

  if (nextIndex >= sp.deckOrder.length) {
    return {
      ...state,
      phase: "FINISHED",
      paused: false,
      teams: updatedTeams,
      activeTeamId: nextActiveTeamId,
      questionRecords: nextRecords,
      speakingState: {
        ...sp,
        dealtCount: nextDealt,
        cardFlipped: false,
        spokenQuestionIds: nextSpoken,
        timerExpired: false,
      },
    };
  }

  const nextCardId = sp.deckOrder[nextIndex];
  const nextQuestion = active.find((q) => q.id === nextCardId);
  const nextTimeLeft = sp.useTimer
    ? sp.timerSeconds
    : (nextQuestion?.timeLimitSeconds ?? 30);

  return {
    ...state,
    phase: "QUESTION_ACTIVE",
    paused: false,
    teams: updatedTeams,
    activeTeamId: nextActiveTeamId,
    questionRecords: nextRecords,
    timeLeftSeconds: nextTimeLeft,
    speakingState: {
      ...sp,
      currentIndex: nextIndex,
      dealtCount: nextDealt,
      cardFlipped: false,
      spokenQuestionIds: nextSpoken,
      timerExpired: false,
    },
  };
}

export function computeWheelTargetRotation(
  sliceIndex: number,
  totalSlices: number,
  currentDeg: number = 0,
  extraSpins: number = 5,
): number {
  const safeSpins = Math.max(1, extraSpins);
  if (totalSlices <= 1) {
    return currentDeg + safeSpins * 360;
  }
  const sliceAngle = 360 / totalSlices;
  const sliceCenterDeg = (sliceIndex + 0.5) * sliceAngle;
  const desiredMod = (360 - (sliceCenterDeg % 360)) % 360;
  const currentMod = ((currentDeg % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  return currentDeg + safeSpins * 360 + delta;
}

export function buildWheelState(
  questions: readonly EditableDeckQuestion[],
  removeAfterSpin: boolean = true,
  maxSpins: number | null = null,
  rand: () => number = Math.random,
): WheelState {
  const activeIds = questions.filter((q) => q.enabled).map((q) => q.id);
  const selectedIds =
    activeIds.length > WHEEL_MAX_SLICES
      ? shuffleArray(activeIds, rand).slice(0, WHEEL_MAX_SLICES)
      : [...activeIds];
  return {
    initialQuestionIds: selectedIds,
    remainingQuestionIds: selectedIds,
    selectedQuestionId: null,
    removeAfterSpin,
    spinning: false,
    rotationDeg: 0,
    currentTeamIndex: 0,
    spinsCompleted: 0,
    maxSpins: removeAfterSpin ? null : maxSpins,
  };
}

export function getWheelState(state: MatchState): WheelState | null {
  return state.wheelState ?? null;
}

export function buildFlashCardsState(
  questions: readonly EditableDeckQuestion[],
  shuffleEnabled: boolean = true,
  invertSides: boolean = false,
  rand: () => number = Math.random,
): FlashCardsState {
  const activeIds = questions.filter((q) => q.enabled).map((q) => q.id);
  const queueQuestionIds = shuffleEnabled
    ? shuffleArray(activeIds, rand)
    : [...activeIds];
  return {
    queueQuestionIds,
    masteredQuestionIds: [],
    reviewCounts: {},
    isFlipped: false,
    flippedOnceOnCurrent: false,
    invertSides,
    undoStack: [],
  };
}

export function getFlashCardsState(
  state: MatchState,
): FlashCardsState | null {
  return state.flashCardsState ?? null;
}

function applyFlashcardDecision(
  state: MatchState,
  mode: "known" | "review",
): MatchState {
  const fc = state.flashCardsState;
  if (
    state.dynamic !== "flash_cards" ||
    state.phase !== "QUESTION_ACTIVE" ||
    !fc ||
    fc.queueQuestionIds.length === 0
  ) {
    return state;
  }

  const headId = fc.queueQuestionIds[0]!;
  const remainingRest = fc.queueQuestionIds.slice(1);
  const snapshot: FlashCardsUndoSnapshot = {
    queueQuestionIds: [...fc.queueQuestionIds],
    masteredQuestionIds: [...fc.masteredQuestionIds],
    reviewCounts: { ...fc.reviewCounts },
    questionRecords: [...state.questionRecords],
  };
  const nextUndoStack = [...fc.undoStack.slice(-19), snapshot];

  if (mode === "known") {
    const nextMastered = fc.masteredQuestionIds.includes(headId)
      ? fc.masteredQuestionIds
      : [...fc.masteredQuestionIds, headId];
    const nextRecords = upsertMemoryQuestionRecord(
      state.questionRecords,
      state.questions,
      headId,
      true,
    );
    const nextPhase: MatchPhase =
      remainingRest.length === 0 ? "FINISHED" : "QUESTION_ACTIVE";
    return {
      ...state,
      phase: nextPhase,
      paused: false,
      questionRecords: nextRecords,
      flashCardsState: {
        ...fc,
        queueQuestionIds: remainingRest,
        masteredQuestionIds: nextMastered,
        isFlipped: false,
        flippedOnceOnCurrent: false,
        undoStack: nextUndoStack,
      },
    };
  }

  const nextQueue = [...remainingRest, headId];
  const nextReviewCounts = {
    ...fc.reviewCounts,
    [headId]: (fc.reviewCounts[headId] ?? 0) + 1,
  };
  const nextRecords = upsertMemoryQuestionRecord(
    state.questionRecords,
    state.questions,
    headId,
    false,
  );
  return {
    ...state,
    paused: false,
    questionRecords: nextRecords,
    flashCardsState: {
      ...fc,
      queueQuestionIds: nextQueue,
      reviewCounts: nextReviewCounts,
      isFlipped: false,
      flippedOnceOnCurrent: false,
      undoStack: nextUndoStack,
    },
  };
}

export function resolveUnjumbleTargetSentence(
  question: Pick<GameQuestion, "options" | "correctOptionId"> & {
    targetSentence?: string;
    targetAnswer?: string;
  },
): string {
  const explicitSentence = question.targetSentence?.trim();
  if (explicitSentence) {
    return explicitSentence;
  }
  const explicitAnswer = question.targetAnswer?.trim();
  if (explicitAnswer) {
    return explicitAnswer;
  }
  const correctOpt = question.options.find(
    (o) => o.id === question.correctOptionId,
  );
  return (correctOpt?.text ?? question.options[0]?.text ?? "").trim();
}

export function tokenizeUnjumbleSentence(sentence: string): string[] {
  return sentence
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.toUpperCase());
}

export function scrambleUnjumbleTokens(
  words: readonly string[],
  rand: () => number = Math.random,
): UnjumbleToken[] {
  const tokens: UnjumbleToken[] = words.map((word, idx) => ({
    tokenId: `tok_${idx}`,
    text: word.toUpperCase(),
    used: false,
  }));
  const uniqueTexts = new Set(tokens.map((t) => t.text));
  if (uniqueTexts.size < 2 || tokens.length < 2) {
    return tokens;
  }

  const originalJoined = tokens.map((t) => t.text).join("\u0000");
  let shuffled = shuffleArray([...tokens], rand);
  let tries = 0;
  while (
    shuffled.map((t) => t.text).join("\u0000") === originalJoined &&
    tries < 12
  ) {
    shuffled = shuffleArray([...tokens], rand);
    tries += 1;
  }

  if (shuffled.map((t) => t.text).join("\u0000") === originalJoined) {
    const swapIdx = shuffled.findIndex((t) => t.text !== shuffled[0]!.text);
    if (swapIdx > 0) {
      const tmp = shuffled[0]!;
      shuffled[0] = shuffled[swapIdx]!;
      shuffled[swapIdx] = tmp;
    }
  }

  return shuffled;
}

export function buildUnjumbleState(
  question: Pick<GameQuestion, "options" | "correctOptionId"> & {
    targetSentence?: string;
    targetAnswer?: string;
  },
  hintAllowed: boolean = true,
  autoCheck: boolean = true,
  rand: () => number = Math.random,
): UnjumbleState {
  const targetSentence = resolveUnjumbleTargetSentence(question);
  const words = tokenizeUnjumbleSentence(targetSentence);
  return {
    targetSentence,
    tokens: scrambleUnjumbleTokens(words, rand),
    placedTokenIds: [],
    lockedSlotIndices: [],
    hintsUsed: 0,
    attempts: 0,
    lastError: false,
    hintAllowed,
    autoCheck,
  };
}

export function getUnjumbleState(state: MatchState): UnjumbleState | null {
  return state.unjumbleState ?? null;
}

function evaluateUnjumbleSubmission(state: MatchState): MatchState {
  const unj = state.unjumbleState;
  const question = getCurrentQuestion(state);
  if (
    state.dynamic !== "unjumble" ||
    state.phase !== "QUESTION_ACTIVE" ||
    !unj ||
    !question
  ) {
    return state;
  }

  const targetWords = tokenizeUnjumbleSentence(unj.targetSentence);
  if (unj.placedTokenIds.length < targetWords.length) {
    return state;
  }

  const tokenById = new Map(unj.tokens.map((t) => [t.tokenId, t]));
  const isMatch =
    unj.placedTokenIds.length === targetWords.length &&
    targetWords.every(
      (word, idx) =>
        (tokenById.get(unj.placedTokenIds[idx] ?? "")?.text.toUpperCase() ??
          "") === word,
    );

  if (isMatch) {
    const speedBonus =
      question.timeLimitSeconds > 0
        ? Math.round((state.timeLeftSeconds / question.timeLimitSeconds) * 250)
        : 0;
    const hintPenalty = unj.hintsUsed * 100;
    const earned = Math.max(100, question.points + speedBonus - hintPenalty);

    const updatedTeams = state.teams.map((team) =>
      team.id === state.activeTeamId
        ? {
            ...team,
            score: team.score + earned,
            correctCount: team.correctCount + 1,
            streak: team.streak + 1,
          }
        : team,
    );

    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: unj.attempts + 1,
      correctAnswers: 1,
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: updatedTeams,
      unjumbleState: {
        ...unj,
        lastError: false,
      },
      questionRecords: [...state.questionRecords, record],
    };
  }

  return {
    ...state,
    unjumbleState: {
      ...unj,
      attempts: unj.attempts + 1,
      lastError: true,
    },
  };
}

export function createInitialMatchState(session: PublicGameSession): MatchState {
  const teams = buildTeamList(4);
  const questions: EditableDeckQuestion[] = session.gameDeck.questions.map((q) => ({
    ...normalizeQuestionType(q),
    enabled: true,
  }));

  return {
    sessionId: session.sessionId,
    deckId: session.gameDeck.deckId,
    lessonId: session.gameDeck.lessonId,
    lessonTitle: session.gameDeck.title,
    ...(session.gameDeck.metadata.subject
      ? { subject: session.gameDeck.metadata.subject }
      : {}),
    ...(session.gameDeck.metadata.grade
      ? { grade: session.gameDeck.metadata.grade }
      : {}),
    ...pickDeckLanguages(session.gameDeck.metadata),
    bnccCodes: session.gameDeck.metadata.bnccCodes,
    ...(session.gameDeck.originalAuthor
      ? { originalAuthor: session.gameDeck.originalAuthor }
      : {}),
    source: session.source,
    ...(session.returnUrl ? { returnUrl: session.returnUrl } : {}),
    mode: "teams_board",
    dynamic: "team_battle",
    turnMode: "simultaneous",
    phase: "LOBBY",
    teams,
    questions,
    currentQuestionIndex: 0,
    activeTeamId: teams[0]!.id,
    selections: {},
    eliminatedOptionIds: [],
    doublePointsTeamIds: [],
    timeLeftSeconds: questions[0]?.timeLimitSeconds ?? 30,
    paused: false,
    startedAtMs: null,
    questionRecords: [],
    tugOfWar: {
      position: 0,
      targetPulls: resolveDefaultTargetPulls(questions.length),
      lockedTeamIds: [],
      lastWinnerTeamId: null,
      lastOutcome: null,
    },
    memoryBoard: null,
    memoryPairs: resolveDefaultMemoryPairs(questions.length),
    gameshow: createDefaultGameshowState(3),
    openBoxBoard: null,
    openBoxBonusEnabled: true,
    anagramState: null,
    anagramHintAllowed: true,
    speakingState: null,
    speakingShuffleEnabled: true,
    speakingTimerSeconds: null,
    unjumbleState: null,
    unjumbleHintAllowed: true,
    unjumbleAutoCheck: true,
    flashCardsState: null,
    flashCardsShuffleEnabled: true,
    flashCardsInvertSides: false,
    wheelState: null,
    wheelRemoveAfterSpin: true,
    wheelMaxSpins: null,
  };
}

export function getActiveQuestions(
  questions: readonly EditableDeckQuestion[],
): EditableDeckQuestion[] {
  return questions.filter((q) => q.enabled);
}

export function resetMatchStateToLobby(state: MatchState): MatchState {
  const active = getPlayableQuestions(state);
  const resetTeams = state.teams.map((team) => ({
    ...team,
    score: 0,
    correctCount: 0,
    streak: 0,
    used5050: false,
    used2x: false,
  }));
  const currentTug = getTugOfWarState(state);

  return {
    ...state,
    matchId: undefined,
    phase: "LOBBY",
    teams: resetTeams,
    currentQuestionIndex: 0,
    activeTeamId: resetTeams[0]?.id ?? state.activeTeamId,
    selections: {},
    eliminatedOptionIds: [],
    doublePointsTeamIds: [],
    timeLeftSeconds: active[0]?.timeLimitSeconds ?? 30,
    paused: false,
    startedAtMs: null,
    questionRecords: [],
    tugOfWar: {
      position: 0,
      targetPulls: currentTug.targetPulls,
      lockedTeamIds: [],
      lastWinnerTeamId: null,
      lastOutcome: null,
    },
    memoryBoard: null,
    memoryPairs: state.memoryPairs ?? 6,
    gameshow: createDefaultGameshowState(getGameshowState(state).bonusInterval),
    openBoxBoard: null,
    openBoxBonusEnabled: state.openBoxBonusEnabled ?? true,
    anagramState: null,
    anagramHintAllowed: state.anagramHintAllowed ?? true,
    speakingState: null,
    speakingShuffleEnabled: state.speakingShuffleEnabled ?? true,
    speakingTimerSeconds: state.speakingTimerSeconds ?? null,
    unjumbleState: null,
    unjumbleHintAllowed: state.unjumbleHintAllowed ?? true,
    unjumbleAutoCheck: state.unjumbleAutoCheck ?? true,
    flashCardsState: null,
    flashCardsShuffleEnabled: state.flashCardsShuffleEnabled ?? true,
    flashCardsInvertSides: state.flashCardsInvertSides ?? false,
    wheelState: null,
    wheelRemoveAfterSpin: state.wheelRemoveAfterSpin ?? true,
    wheelMaxSpins: state.wheelMaxSpins ?? null,
  };
}

/** These games use the text of the right answer, which True/False repeats. */
const DYNAMICS_WITHOUT_TRUE_FALSE: ReadonlySet<GameDynamic> = new Set([
  "memory_game",
  "anagram",
  "unjumble",
]);

export function skipsTrueFalse(dynamic: GameDynamic): boolean {
  return DYNAMICS_WITHOUT_TRUE_FALSE.has(dynamic);
}

/** Active questions the selected game can actually use. */
export function getPlayableQuestions(state: {
  dynamic: GameDynamic;
  questions: readonly EditableDeckQuestion[];
}): EditableDeckQuestion[] {
  const active = getActiveQuestions(state.questions);
  return skipsTrueFalse(state.dynamic)
    ? active.filter((q) => q.type !== "true_false")
    : active;
}

/** Active questions that block starting, sharing, exporting or saving. */
export function getIncompleteQuestions(
  questions: readonly EditableDeckQuestion[],
): EditableDeckQuestion[] {
  return getActiveQuestions(questions).filter(
    (q) => getQuestionIssues(q).length > 0,
  );
}

export function canDisableQuestion(
  questions: readonly EditableDeckQuestion[],
  questionId: string,
): boolean {
  const target = questions.find((q) => q.id === questionId);
  if (!target || !target.enabled) {
    return true;
  }
  return questions.filter((q) => q.enabled).length > 1;
}

export function canDeleteQuestion(
  questions: readonly EditableDeckQuestion[],
  questionId: string,
): boolean {
  if (questions.length <= 1) {
    return false;
  }
  const target = questions.find((q) => q.id === questionId);
  if (!target) {
    return false;
  }
  if (target.enabled) {
    return questions.filter((q) => q.enabled).length > 1;
  }
  return true;
}

function buildNewCustomQuestionId(existingIds: readonly string[]): string {
  const used = new Set(existingIds);
  let idx = existingIds.length + 1;
  let candidate = `q_custom_${Date.now().toString(36)}_${idx}`;
  while (used.has(candidate)) {
    idx += 1;
    candidate = `q_custom_${Date.now().toString(36)}_${idx}`;
  }
  return candidate;
}

export function getCurrentQuestion(
  state: MatchState,
): EditableDeckQuestion | undefined {
  const active = getPlayableQuestions(state);
  if (state.dynamic === "speaking_cards" && state.speakingState) {
    const cardId =
      state.speakingState.deckOrder[state.speakingState.currentIndex];
    if (cardId) {
      return active.find((q) => q.id === cardId) ?? active[0];
    }
  }
  if (state.dynamic === "flash_cards" && state.flashCardsState) {
    const headId = state.flashCardsState.queueQuestionIds[0];
    if (headId) {
      return active.find((q) => q.id === headId) ?? active[0];
    }
  }
  if (state.dynamic === "spin_the_wheel" && state.wheelState?.selectedQuestionId) {
    return (
      active.find((q) => q.id === state.wheelState!.selectedQuestionId) ??
      active[0]
    );
  }
  return active[state.currentQuestionIndex];
}

export function getCollectiveSelectedOption(
  state: MatchState,
): OptionId | undefined {
  const slotId = state.teams[0]?.id;
  if (slotId && state.selections[slotId]) {
    return state.selections[slotId];
  }
  return Object.values(state.selections)[0];
}

function getCompetingTeams(state: MatchState): TeamState[] {
  if (state.dynamic === "collective_challenge") {
    return state.teams.slice(0, 1);
  }
  if (
    state.turnMode === "turn_based" ||
    state.dynamic === "open_the_box" ||
    state.dynamic === "spin_the_wheel"
  ) {
    const activeMatch = state.teams.find((t) => t.id === state.activeTeamId);
    if (activeMatch) {
      return [activeMatch];
    }
    const turnIdx = state.currentQuestionIndex % state.teams.length;
    const team = state.teams[turnIdx];
    return team ? [team] : state.teams;
  }
  return state.teams;
}

function revealCurrentQuestion(state: MatchState): MatchState {
  if (state.phase !== "QUESTION_ACTIVE") {
    return state;
  }

  const question = getCurrentQuestion(state);
  if (!question) {
    return { ...state, phase: "FINISHED" };
  }

  if (state.dynamic === "unjumble") {
    const unj = state.unjumbleState;
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: unj?.attempts ?? 0,
      correctAnswers: 0,
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: state.teams.map((team) =>
        team.id === state.activeTeamId ? { ...team, streak: 0 } : team,
      ),
      unjumbleState: unj ? { ...unj, lastError: false } : null,
      questionRecords: [...state.questionRecords, record],
    };
  }

  if (state.dynamic === "anagram") {
    const anag = state.anagramState;
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: anag?.attempts ?? 0,
      correctAnswers: 0,
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: state.teams.map((team) =>
        team.id === state.activeTeamId ? { ...team, streak: 0 } : team,
      ),
      anagramState: anag ? { ...anag, lastAttemptWrong: false } : null,
      questionRecords: [...state.questionRecords, record],
    };
  }

  if (state.dynamic === "tug_of_war") {
    const tug = getTugOfWarState(state);
    const totalAnswers = Object.keys(state.selections).length;
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers,
      correctAnswers: 0,
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: state.teams.map((team) => ({ ...team, streak: 0 })),
      tugOfWar: {
        ...tug,
        lockedTeamIds: state.teams.map((team) => team.id),
        lastWinnerTeamId: null,
        lastOutcome: state.timeLeftSeconds <= 0 ? "timeout" : "both_wrong",
      },
      questionRecords: [...state.questionRecords, record],
    };
  }

  const competing = getCompetingTeams(state);
  const competingIds = new Set(competing.map((t) => t.id));
  const speedBonus =
    (state.dynamic === "classic" || state.dynamic === "gameshow_quiz") &&
    question.timeLimitSeconds > 0
      ? Math.round((state.timeLeftSeconds / question.timeLimitSeconds) * 250)
      : 0;
  const currentGameshow = getGameshowState(state);

  let totalAnswers = 0;
  let correctAnswers = 0;
  const chosenInRound: OptionId[] = [];

  const updatedTeams = state.teams.map((team) => {
    if (!competingIds.has(team.id)) {
      return team;
    }
    const chosenOption = state.selections[team.id];
    if (!chosenOption) {
      return { ...team, streak: 0 };
    }

    totalAnswers += 1;
    chosenInRound.push(chosenOption);
    const isCorrect = chosenOption === question.correctOptionId;
    if (!isCorrect) {
      return { ...team, streak: 0 };
    }

    correctAnswers += 1;
    const nextStreak = team.streak + 1;
    const streakBonus =
      state.dynamic === "classic" ? Math.min(nextStreak - 1, 4) * 100 : 0;
    const wildcardMultiplier =
      (state.dynamic === "team_battle" || state.dynamic === "gameshow_quiz") &&
      state.doublePointsTeamIds.includes(team.id)
        ? 2
        : 1;
    const bonusMultiplier =
      state.dynamic === "gameshow_quiz"
        ? Math.max(1, currentGameshow.multiplierByTeamId[team.id] ?? 1)
        : 1;
    const openBox = getActiveOpenBox(state);
    const openBoxFlatBonus =
      state.dynamic === "open_the_box" && openBox?.bonusType === "plus_200"
        ? 200
        : 0;
    const openBoxMultiplier =
      state.dynamic === "open_the_box" && openBox?.bonusType === "double"
        ? 2
        : 1;
    const multiplier =
      wildcardMultiplier * bonusMultiplier * openBoxMultiplier;
    const earned =
      (question.points + speedBonus + streakBonus + openBoxFlatBonus) *
      multiplier;

    return {
      ...team,
      score: team.score + earned,
      correctCount: team.correctCount + 1,
      streak: nextStreak,
    };
  });

  let nextGameshow = state.gameshow ?? createDefaultGameshowState();
  if (state.dynamic === "gameshow_quiz") {
    const nextMult = { ...currentGameshow.multiplierByTeamId };
    let multChanged = false;
    for (const cId of competingIds) {
      if (cId in nextMult) {
        delete nextMult[cId];
        multChanged = true;
      }
    }
    if (multChanged) {
      nextGameshow = { ...currentGameshow, multiplierByTeamId: nextMult };
    }
  }

  const roundOptionCounts = buildOptionCountsFromValues(chosenInRound);
  const record: QuestionOutcomeRecord = {
    questionId: question.id,
    prompt: question.prompt,
    correctOptionId: question.correctOptionId,
    ...(question.explanation ? { explanation: question.explanation } : {}),
    ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
    totalAnswers,
    correctAnswers,
    ...(roundOptionCounts ? { optionCounts: roundOptionCounts } : {}),
  };

  const existingRecordIdx =
    state.dynamic === "spin_the_wheel"
      ? state.questionRecords.findIndex((rec) => rec.questionId === question.id)
      : -1;
  const nextQuestionRecords =
    existingRecordIdx >= 0
      ? state.questionRecords.map((rec, idx) =>
          idx === existingRecordIdx
            ? {
                ...rec,
                totalAnswers: rec.totalAnswers + totalAnswers,
                correctAnswers: rec.correctAnswers + correctAnswers,
                ...(mergeOptionCounts(rec.optionCounts, roundOptionCounts)
                  ? {
                      optionCounts: mergeOptionCounts(
                        rec.optionCounts,
                        roundOptionCounts,
                      ),
                    }
                  : {}),
              }
            : rec,
        )
      : [...state.questionRecords, record];

  return {
    ...state,
    phase: "REVEAL_ANSWER",
    paused: false,
    teams: updatedTeams,
    gameshow: nextGameshow,
    questionRecords: nextQuestionRecords,
  };
}

function resolveTugOfWarAttempt(
  state: MatchState,
  teamId: string,
  optionId: OptionId,
): MatchState {
  if (state.phase !== "QUESTION_ACTIVE" || state.dynamic !== "tug_of_war") {
    return state;
  }
  const question = getCurrentQuestion(state);
  if (!question) return state;
  if (state.eliminatedOptionIds.includes(optionId)) {
    return state;
  }
  if (!question.options.some((opt) => opt.id === optionId)) {
    return state;
  }

  const teamIndex = state.teams.findIndex((t) => t.id === teamId);
  if (teamIndex < 0 || teamIndex > 1) {
    return state;
  }

  const tug = getTugOfWarState(state);
  if (tug.lockedTeamIds.includes(teamId)) {
    return state;
  }

  const nextSelections: Record<string, OptionId> = {
    ...state.selections,
    [teamId]: optionId,
  };

  if (optionId === question.correctOptionId) {
    const direction = teamIndex === 0 ? -1 : 1;
    const nextPosition = tug.position + direction;
    const updatedTeams = state.teams.map((team) =>
      team.id === teamId
        ? {
            ...team,
            score: team.score + question.points,
            correctCount: team.correctCount + 1,
            streak: team.streak + 1,
          }
        : { ...team, streak: 0 },
    );
    const tugOptionCounts = buildOptionCountsFromValues(
      Object.values(nextSelections),
    );
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: Object.keys(nextSelections).length,
      correctAnswers: 1,
      ...(tugOptionCounts ? { optionCounts: tugOptionCounts } : {}),
    };

    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: updatedTeams,
      selections: nextSelections,
      tugOfWar: {
        ...tug,
        position: nextPosition,
        lockedTeamIds: state.teams.map((t) => t.id),
        lastWinnerTeamId: teamId,
        lastOutcome: "pull",
      },
      questionRecords: [...state.questionRecords, record],
    };
  }

  const nextLocked = [...tug.lockedTeamIds, teamId];
  const updatedTeams = state.teams.map((team) =>
    team.id === teamId ? { ...team, streak: 0 } : team,
  );

  if (nextLocked.length >= state.teams.length) {
    const tugOptionCounts = buildOptionCountsFromValues(
      Object.values(nextSelections),
    );
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: Object.keys(nextSelections).length,
      correctAnswers: 0,
      ...(tugOptionCounts ? { optionCounts: tugOptionCounts } : {}),
    };
    return {
      ...state,
      phase: "REVEAL_ANSWER",
      paused: false,
      teams: updatedTeams,
      selections: nextSelections,
      tugOfWar: {
        ...tug,
        lockedTeamIds: nextLocked,
        lastWinnerTeamId: null,
        lastOutcome: "both_wrong",
      },
      questionRecords: [...state.questionRecords, record],
    };
  }

  return {
    ...state,
    teams: updatedTeams,
    selections: nextSelections,
    tugOfWar: {
      ...tug,
      lockedTeamIds: nextLocked,
    },
  };
}

export function gameReducer(state: MatchState, action: GameAction): MatchState {
  switch (action.type) {
    case "SET_DYNAMIC": {
      if (state.phase !== "LOBBY") return state;
      const activeCount = getPlayableQuestions({
        dynamic: action.dynamic,
        questions: state.questions,
      }).length;
      const currentTug = getTugOfWarState(state);
      const nextTeams =
        action.dynamic === "tug_of_war"
          ? buildTeamList(2, state.teams)
          : action.dynamic === "memory_game"
            ? buildTeamList(Math.min(2, state.teams.length), state.teams, 1)
            : action.dynamic === "gameshow_quiz"
              ? buildTeamList(Math.max(1, state.teams.length), state.teams, 1)
              : action.dynamic === "open_the_box"
                ? buildTeamList(
                    Math.max(1, state.teams.length),
                    state.teams,
                    1,
                  )
                : action.dynamic === "anagram"
                  ? buildTeamList(
                      Math.max(1, state.teams.length),
                      state.teams,
                      1,
                    )
                  : action.dynamic === "speaking_cards"
                    ? buildTeamList(
                        Math.max(1, state.teams.length),
                        state.teams,
                        1,
                      )
                    : action.dynamic === "unjumble"
                      ? buildTeamList(
                          Math.max(1, state.teams.length),
                          state.teams,
                          1,
                        )
                      : action.dynamic === "flash_cards"
                        ? buildTeamList(1, state.teams, 1)
                        : action.dynamic === "spin_the_wheel"
                          ? buildTeamList(
                              Math.max(1, state.teams.length),
                              state.teams,
                              1,
                            )
                          : buildTeamList(
                              Math.max(2, state.teams.length),
                              state.teams,
                            );
      return {
        ...state,
        dynamic: action.dynamic,
        teams: nextTeams,
        activeTeamId: nextTeams[0]!.id,
        selections: {},
        turnMode:
          action.dynamic === "open_the_box" ||
          action.dynamic === "spin_the_wheel"
            ? "turn_based"
            : state.turnMode,
        memoryPairs:
          action.dynamic === "memory_game"
            ? resolveDefaultMemoryPairs(activeCount)
            : state.memoryPairs,
        gameshow: createDefaultGameshowState(
          getGameshowState(state).bonusInterval,
        ),
        anagramState: null,
        speakingState: null,
        unjumbleState: null,
        flashCardsState: null,
        wheelState: null,
        tugOfWar: {
          position: 0,
          targetPulls:
            action.dynamic === "tug_of_war"
              ? (state.tugOfWar?.targetPulls ??
                resolveDefaultTargetPulls(activeCount))
              : currentTug.targetPulls,
          lockedTeamIds: [],
          lastWinnerTeamId: null,
          lastOutcome: null,
        },
      };
    }

    case "SET_TURN_MODE": {
      if (state.phase !== "LOBBY") return state;
      return { ...state, turnMode: action.turnMode };
    }

    case "SET_TEAM_COUNT": {
      if (state.phase !== "LOBBY") return state;
      if (state.dynamic === "tug_of_war") {
        const twoTeams = buildTeamList(2, state.teams);
        return {
          ...state,
          teams: twoTeams,
          activeTeamId: twoTeams[0]!.id,
        };
      }
      if (state.dynamic === "memory_game") {
        const memTeams = buildTeamList(
          Math.max(1, Math.min(2, action.count)),
          state.teams,
          1,
        );
        return {
          ...state,
          teams: memTeams,
          activeTeamId: memTeams[0]!.id,
        };
      }
      if (state.dynamic === "gameshow_quiz") {
        const gsTeams = buildTeamList(action.count, state.teams, 1);
        return {
          ...state,
          teams: gsTeams,
          activeTeamId: gsTeams[0]!.id,
        };
      }
      if (
        state.dynamic === "open_the_box" ||
        state.dynamic === "anagram" ||
        state.dynamic === "speaking_cards" ||
        state.dynamic === "unjumble" ||
        state.dynamic === "spin_the_wheel"
      ) {
        const customTeams = buildTeamList(action.count, state.teams, 1);
        return {
          ...state,
          teams: customTeams,
          activeTeamId: customTeams[0]!.id,
        };
      }
      const nextTeams = buildTeamList(action.count, state.teams);
      return {
        ...state,
        teams: nextTeams,
        activeTeamId: nextTeams[0]!.id,
      };
    }

    case "SET_TUG_OF_WAR_TARGET": {
      if (state.phase !== "LOBBY") return state;
      if (!Number.isFinite(action.targetPulls)) return state;
      const clamped = Math.max(1, Math.min(12, Math.round(action.targetPulls)));
      const currentTug = getTugOfWarState(state);
      return {
        ...state,
        tugOfWar: {
          ...currentTug,
          targetPulls: clamped,
        },
      };
    }

    case "UPDATE_TEAM": {
      const nextName = action.name.trim() || "Equipe";
      return {
        ...state,
        teams: state.teams.map((team) =>
          team.id === action.teamId
            ? { ...team, name: nextName, color: action.color }
            : team,
        ),
      };
    }

    case "TOGGLE_QUESTION_ENABLED": {
      if (state.phase !== "LOBBY") return state;
      if (!canDisableQuestion(state.questions, action.questionId)) {
        return state;
      }
      return {
        ...state,
        questions: state.questions.map((q) =>
          q.id === action.questionId ? { ...q, enabled: !q.enabled } : q,
        ),
      };
    }

    case "UPDATE_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        questions: state.questions.map((q) =>
          q.id === action.questionId
            ? {
                ...q,
                ...action.patch,
                ...(action.patch.correctOptionId
                  ? { missingAnswer: false }
                  : {}),
              }
            : q,
        ),
      };
    }

    case "CONVERT_QUESTION_TYPE":
    case "ADD_OPTION":
    case "REMOVE_OPTION": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        questions: state.questions.map((q) => {
          if (q.id !== action.questionId) return q;
          if (action.type === "ADD_OPTION") return addOption(q);
          if (action.type === "REMOVE_OPTION") {
            return removeOption(q, action.optionId);
          }
          return convertQuestionType(q, action.to, action.locale);
        }),
      };
    }

    case "ADD_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      if (state.questions.length >= MAX_QUESTIONS_PER_GAME) return state;
      const newId = buildNewCustomQuestionId(state.questions.map((q) => q.id));
      const type = action.question?.type ?? "multiple_choice";
      const newQuestion: EditableDeckQuestion = {
        id: newId,
        type,
        prompt: action.question?.prompt ?? "",
        options:
          action.question?.options ??
          (type === "true_false"
            ? trueFalseOptions(action.locale)
            : (["A", "B", "C", "D"] as const).map((id) => ({ id, text: "" }))),
        correctOptionId: action.question?.correctOptionId ?? "A",
        ...(action.question?.correctOptionId ? {} : { missingAnswer: true }),
        ...(action.question?.explanation
          ? { explanation: action.question.explanation }
          : {}),
        ...(action.question?.bnccCode
          ? { bnccCode: action.question.bnccCode }
          : state.bnccCodes[0]
            ? { bnccCode: state.bnccCodes[0] }
            : {}),
        timeLimitSeconds: action.question?.timeLimitSeconds ?? 30,
        points: action.question?.points ?? 1000,
        confidence: action.question?.confidence ?? "high",
        enabled: true,
      };
      return {
        ...state,
        questions: [...state.questions, newQuestion],
      };
    }

    case "DUPLICATE_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      const targetIndex = state.questions.findIndex(
        (q) => q.id === action.questionId,
      );
      if (targetIndex < 0) return state;
      if (state.questions.length >= MAX_QUESTIONS_PER_GAME) return state;
      const source = state.questions[targetIndex]!;
      const cloneId = buildNewCustomQuestionId(state.questions.map((q) => q.id));
      const cloned: EditableDeckQuestion = {
        ...source,
        id: cloneId,
        options: source.options.map((opt) => ({ ...opt })),
        prompt: source.prompt.trim() ? `${source.prompt} (Cópia)` : "",
        enabled: true,
      };
      const next = [...state.questions];
      next.splice(targetIndex + 1, 0, cloned);
      return { ...state, questions: next };
    }

    case "DELETE_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      if (!canDeleteQuestion(state.questions, action.questionId)) {
        return state;
      }
      return {
        ...state,
        questions: state.questions.filter((q) => q.id !== action.questionId),
      };
    }

    case "MOVE_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      const idx = state.questions.findIndex((q) => q.id === action.questionId);
      if (idx < 0) return state;
      const targetIdx = action.direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.questions.length) return state;
      const next = [...state.questions];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved!);
      return { ...state, questions: next };
    }

    case "APPLY_TIME_TO_ALL": {
      if (state.phase !== "LOBBY") return state;
      if (!ALLOWED_TIME_LIMITS.includes(action.timeLimitSeconds)) return state;
      return {
        ...state,
        questions: state.questions.map((q) => ({
          ...q,
          timeLimitSeconds: action.timeLimitSeconds,
        })),
      };
    }

    case "UPDATE_METADATA": {
      if (state.phase !== "LOBBY") return state;
      const nextTitle =
        action.title !== undefined
          ? action.title.slice(0, 180)
          : state.lessonTitle;
      const nextSubject =
        action.subject !== undefined
          ? action.subject.trim().slice(0, 80) || undefined
          : state.subject;
      const nextGrade =
        action.grade !== undefined
          ? action.grade.trim().slice(0, 80) || undefined
          : state.grade;
      return {
        ...state,
        lessonTitle: nextTitle,
        subject: nextSubject,
        grade: nextGrade,
      };
    }

    case "SHUFFLE_QUESTIONS": {
      if (state.phase !== "LOBBY") return state;
      const rand = action.seedRandom ?? Math.random;
      const copy = [...state.questions];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = copy[i]!;
        copy[i] = copy[j]!;
        copy[j] = tmp;
      }
      return { ...state, questions: copy };
    }

    case "SET_DECK_LANGUAGE": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        language: action.language,
        optionsLanguage: action.optionsLanguage,
      };
    }

    case "REPLACE_TRANSLATED_DECK": {
      if (state.phase !== "LOBBY") return state;
      const byId = new Map(action.questions.map((q) => [q.id, q]));
      return {
        ...state,
        // The translation covers the answers too.
        ...(action.language
          ? { language: action.language, optionsLanguage: undefined }
          : {}),
        lessonTitle: action.title.trim() || state.lessonTitle,
        questions: state.questions.map((existing) => {
          const translated = byId.get(existing.id);
          if (!translated) return existing;
          return {
            ...existing,
            prompt: translated.prompt,
            options: translated.options.map((opt) => ({ ...opt })),
            correctOptionId: translated.correctOptionId,
            ...(translated.explanation !== undefined
              ? { explanation: translated.explanation }
              : {}),
            ...(translated.targetAnswer !== undefined
              ? { targetAnswer: translated.targetAnswer }
              : {}),
            ...(translated.targetSentence !== undefined
              ? { targetSentence: translated.targetSentence }
              : {}),
          };
        }),
      };
    }

    case "START_GAME": {
      const active = getPlayableQuestions(state);
      if (
        active.length === 0 ||
        getIncompleteQuestions(state.questions).length > 0
      ) {
        return state;
      }
      const resetTeams = (
        state.dynamic === "tug_of_war"
          ? buildTeamList(2, state.teams)
          : state.teams
      ).map((team) => ({
        ...team,
        score: 0,
        correctCount: 0,
        streak: 0,
        used5050: false,
        used2x: false,
      }));
      const currentTug = getTugOfWarState(state);

      const isMemory = state.dynamic === "memory_game";
      const memoryBoard = isMemory
        ? buildMemoryBoard(state.questions, state.memoryPairs)
        : null;
      const openBoxBoard =
        state.dynamic === "open_the_box"
          ? buildOpenBoxBoard(
              state.questions,
              state.openBoxBonusEnabled ?? true,
            )
          : null;
      const anagramState =
        state.dynamic === "anagram"
          ? buildAnagramState(active[0]!, state.anagramHintAllowed ?? true)
          : null;
      const unjumbleState =
        state.dynamic === "unjumble"
          ? buildUnjumbleState(
              active[0]!,
              state.unjumbleHintAllowed ?? true,
              state.unjumbleAutoCheck ?? true,
            )
          : null;
      const flashCardsState =
        state.dynamic === "flash_cards"
          ? buildFlashCardsState(
              state.questions,
              state.flashCardsShuffleEnabled ?? true,
              state.flashCardsInvertSides ?? false,
            )
          : null;
      const wheelState =
        state.dynamic === "spin_the_wheel"
          ? buildWheelState(
              state.questions,
              state.wheelRemoveAfterSpin ?? true,
              state.wheelMaxSpins ?? null,
            )
          : null;
      const speakingState =
        state.dynamic === "speaking_cards"
          ? buildSpeakingState(
              state.questions,
              state.speakingShuffleEnabled ?? true,
              state.speakingTimerSeconds ?? null,
            )
          : null;
      const firstSpeakingQuestion =
        speakingState && speakingState.deckOrder[0]
          ? active.find((q) => q.id === speakingState.deckOrder[0])
          : undefined;

      return {
        ...state,
        phase: "QUESTION_ACTIVE",
        teams: resetTeams,
        currentQuestionIndex: 0,
        activeTeamId: resetTeams[0]!.id,
        selections: {},
        eliminatedOptionIds: [],
        doublePointsTeamIds: [],
        timeLeftSeconds:
          state.dynamic === "speaking_cards" && speakingState
            ? speakingState.useTimer
              ? speakingState.timerSeconds
              : (firstSpeakingQuestion?.timeLimitSeconds ?? 30)
            : active[0]!.timeLimitSeconds,
        paused: false,
        startedAtMs: action.nowMs ?? Date.now(),
        questionRecords: [],
        tugOfWar: {
          position: 0,
          targetPulls: currentTug.targetPulls,
          lockedTeamIds: [],
          lastWinnerTeamId: null,
          lastOutcome: null,
        },
        memoryBoard,
        gameshow: createDefaultGameshowState(
          getGameshowState(state).bonusInterval,
        ),
        openBoxBoard,
        anagramState,
        speakingState,
        unjumbleState,
        flashCardsState,
        wheelState,
      };
    }

    case "SET_ACTIVE_TEAM": {
      if (!state.teams.some((t) => t.id === action.teamId)) {
        return state;
      }
      return { ...state, activeTeamId: action.teamId };
    }

    case "PICK_RANDOM_TEAM": {
      if (
        state.phase !== "QUESTION_ACTIVE" ||
        state.dynamic === "collective_challenge" ||
        state.dynamic === "tug_of_war" ||
        state.teams.length < 2
      ) {
        return state;
      }
      const candidates = state.teams.filter((t) => t.id !== state.activeTeamId);
      const pool = candidates.length > 0 ? candidates : state.teams;
      const rand = action.seedRandom ?? Math.random;
      const chosen = pool[Math.floor(rand() * pool.length) % pool.length];
      if (!chosen) return state;
      return {
        ...state,
        activeTeamId: chosen.id,
      };
    }

    case "CLEAR_SELECTION": {
      if (state.phase !== "QUESTION_ACTIVE") return state;
      if (state.dynamic === "tug_of_war") return state;
      const targetTeamId =
        state.dynamic === "collective_challenge"
          ? state.teams[0]?.id
          : (action.teamId ?? state.activeTeamId);
      if (!targetTeamId || !(targetTeamId in state.selections)) {
        return state;
      }
      const nextSelections = { ...state.selections };
      delete nextSelections[targetTeamId];
      return {
        ...state,
        selections: nextSelections,
      };
    }

    case "ADD_TIME": {
      if (state.phase !== "QUESTION_ACTIVE" || state.dynamic === "memory_game") {
        return state;
      }
      const delta = action.seconds ?? 15;
      if (!Number.isFinite(delta) || delta <= 0) return state;
      return {
        ...state,
        timeLeftSeconds: Math.min(180, state.timeLeftSeconds + Math.round(delta)),
      };
    }

    case "TUG_OF_WAR_ANSWER": {
      return resolveTugOfWarAttempt(state, action.teamId, action.optionId);
    }

    case "SELECT_TEAM_OPTION": {
      if (state.dynamic === "tug_of_war") {
        return resolveTugOfWarAttempt(state, action.teamId, action.optionId);
      }
      if (state.phase !== "QUESTION_ACTIVE") return state;
      const question = getCurrentQuestion(state);
      if (!question) return state;
      if (state.eliminatedOptionIds.includes(action.optionId)) {
        return state;
      }
      if (!question.options.some((opt) => opt.id === action.optionId)) {
        return state;
      }
      if (state.dynamic === "collective_challenge") {
        const collectiveSlotId = state.teams[0]!.id;
        return {
          ...state,
          activeTeamId: collectiveSlotId,
          selections: {
            [collectiveSlotId]: action.optionId,
          },
        };
      }
      return {
        ...state,
        selections: {
          ...state.selections,
          [action.teamId]: action.optionId,
        },
      };
    }

    case "ACTIVATE_WILDCARD_5050": {
      if (
        state.phase !== "QUESTION_ACTIVE" ||
        (state.dynamic !== "team_battle" && state.dynamic !== "gameshow_quiz")
      ) {
        return state;
      }
      const team = state.teams.find((t) => t.id === action.teamId);
      const question = getCurrentQuestion(state);
      if (
        !team ||
        team.used5050 ||
        !question ||
        question.options.length < 3 ||
        state.eliminatedOptionIds.length > 0
      ) {
        return state;
      }

      const wrongOptionIds = question.options
        .filter((opt) => opt.id !== question.correctOptionId)
        .map((opt) => opt.id)
        .slice(0, 2);

      const cleanedSelections = { ...state.selections };
      for (const [tId, selectedOpt] of Object.entries(cleanedSelections)) {
        if (wrongOptionIds.includes(selectedOpt)) {
          delete cleanedSelections[tId];
        }
      }

      return {
        ...state,
        teams: state.teams.map((t) =>
          t.id === action.teamId ? { ...t, used5050: true } : t,
        ),
        eliminatedOptionIds: wrongOptionIds,
        selections: cleanedSelections,
      };
    }

    case "ACTIVATE_WILDCARD_2X": {
      if (
        state.phase !== "QUESTION_ACTIVE" ||
        (state.dynamic !== "team_battle" && state.dynamic !== "gameshow_quiz")
      ) {
        return state;
      }
      const team = state.teams.find((t) => t.id === action.teamId);
      if (
        !team ||
        team.used2x ||
        state.doublePointsTeamIds.includes(action.teamId)
      ) {
        return state;
      }
      return {
        ...state,
        teams: state.teams.map((t) =>
          t.id === action.teamId ? { ...t, used2x: true } : t,
        ),
        doublePointsTeamIds: [...state.doublePointsTeamIds, action.teamId],
      };
    }

    case "ACTIVATE_WILDCARD_EXTRA_TIME": {
      if (
        state.phase !== "QUESTION_ACTIVE" ||
        state.dynamic !== "gameshow_quiz"
      ) {
        return state;
      }
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) {
        return state;
      }
      const gs = getGameshowState(state);
      if (gs.extraTimeUsedByTeamId[action.teamId]) {
        return state;
      }
      const delta = action.seconds ?? 15;
      if (!Number.isFinite(delta) || delta <= 0) {
        return state;
      }
      return {
        ...state,
        timeLeftSeconds: Math.min(180, state.timeLeftSeconds + Math.round(delta)),
        gameshow: {
          ...gs,
          extraTimeUsedByTeamId: {
            ...gs.extraTimeUsedByTeamId,
            [action.teamId]: true,
          },
        },
      };
    }

    case "TOGGLE_PAUSE": {
      if (state.phase !== "QUESTION_ACTIVE" || state.dynamic === "memory_game") {
        return state;
      }
      return { ...state, paused: !state.paused };
    }

    case "TICK_TIMER": {
      if (state.dynamic === "speaking_cards") {
        const sp = state.speakingState;
        if (
          state.phase !== "QUESTION_ACTIVE" ||
          state.paused ||
          !sp ||
          !sp.useTimer ||
          sp.timerExpired
        ) {
          return state;
        }
        if (state.timeLeftSeconds <= 1) {
          return {
            ...state,
            timeLeftSeconds: 0,
            speakingState: {
              ...sp,
              timerExpired: true,
            },
          };
        }
        return { ...state, timeLeftSeconds: state.timeLeftSeconds - 1 };
      }

      if (
        state.phase !== "QUESTION_ACTIVE" ||
        state.paused ||
        state.dynamic === "memory_game" ||
        state.dynamic === "flash_cards" ||
        (state.dynamic === "open_the_box" &&
          getOpenBoxBoard(state)?.activeBoxNumber == null) ||
        (state.dynamic === "spin_the_wheel" &&
          (getWheelState(state)?.selectedQuestionId == null ||
            Boolean(getWheelState(state)?.spinning)))
      ) {
        return state;
      }
      if (state.timeLeftSeconds <= 1) {
        return revealCurrentQuestion({ ...state, timeLeftSeconds: 0 });
      }
      return { ...state, timeLeftSeconds: state.timeLeftSeconds - 1 };
    }

    case "REVEAL_ANSWER": {
      if (
        state.dynamic === "memory_game" ||
        state.dynamic === "speaking_cards" ||
        state.dynamic === "flash_cards"
      ) {
        return state;
      }
      return revealCurrentQuestion(state);
    }

    case "ADVANCE_STEP": {
      const activeQuestions = getPlayableQuestions(state);
      if (state.phase === "REVEAL_ANSWER") {
        if (state.dynamic === "spin_the_wheel") {
          const wheel = getWheelState(state);
          if (!wheel) {
            return { ...state, phase: "FINISHED" };
          }
          const nextSpins = wheel.spinsCompleted + 1;
          const nextRemaining = wheel.removeAfterSpin
            ? wheel.remainingQuestionIds.filter(
                (id) => id !== wheel.selectedQuestionId,
              )
            : wheel.remainingQuestionIds;
          const targetSpins = wheel.removeAfterSpin
            ? null
            : (wheel.maxSpins ?? wheel.initialQuestionIds.length);
          const done =
            nextRemaining.length === 0 ||
            (targetSpins !== null && nextSpins >= targetSpins);

          if (done) {
            return {
              ...state,
              phase: "FINISHED",
              paused: false,
              wheelState: {
                ...wheel,
                remainingQuestionIds: nextRemaining,
                selectedQuestionId: null,
                spinning: false,
                spinsCompleted: nextSpins,
              },
            };
          }

          const nextTeamIndex =
            (wheel.currentTeamIndex + 1) % Math.max(1, state.teams.length);
          const nextTeam = state.teams[nextTeamIndex] ?? state.teams[0];
          return {
            ...state,
            phase: "QUESTION_ACTIVE",
            currentQuestionIndex: 0,
            activeTeamId: nextTeam?.id ?? state.activeTeamId,
            selections: {},
            eliminatedOptionIds: [],
            doublePointsTeamIds: [],
            timeLeftSeconds: activeQuestions[0]?.timeLimitSeconds ?? 30,
            paused: false,
            wheelState: {
              ...wheel,
              remainingQuestionIds: nextRemaining,
              selectedQuestionId: null,
              spinning: false,
              currentTeamIndex: nextTeamIndex,
              spinsCompleted: nextSpins,
            },
          };
        }
        if (state.dynamic === "open_the_box") {
          const board = getOpenBoxBoard(state);
          if (!board) {
            return { ...state, phase: "FINISHED" };
          }
          const activeBoxNumber = board.activeBoxNumber;
          const boxes = board.boxes.map((box) => {
            if (activeBoxNumber !== null && box.boxNumber === activeBoxNumber) {
              const record = [...state.questionRecords]
                .reverse()
                .find((rec) => rec.questionId === box.questionId);
              return {
                ...box,
                opened: true,
                answeredCorrectly: record
                  ? record.correctAnswers > 0
                  : undefined,
              };
            }
            return box;
          });
          const allOpened = boxes.every((box) => box.opened);
          if (allOpened) {
            return {
              ...state,
              phase: "FINISHED",
              openBoxBoard: { ...board, boxes, activeBoxNumber: null },
            };
          }
          const nextTeamIndex =
            (board.currentTeamIndex + 1) % Math.max(1, state.teams.length);
          const nextTeam = state.teams[nextTeamIndex] ?? state.teams[0];
          return {
            ...state,
            phase: "QUESTION_ACTIVE",
            currentQuestionIndex: 0,
            activeTeamId: nextTeam?.id ?? state.activeTeamId,
            selections: {},
            eliminatedOptionIds: [],
            doublePointsTeamIds: [],
            timeLeftSeconds: activeQuestions[0]?.timeLimitSeconds ?? 30,
            paused: false,
            openBoxBoard: {
              ...board,
              boxes,
              activeBoxNumber: null,
              currentTeamIndex: nextTeamIndex,
            },
          };
        }
        if (state.dynamic === "tug_of_war") {
          const tug = getTugOfWarState(state);
          const knockoutReached = Math.abs(tug.position) >= tug.targetPulls;
          const isLast = state.currentQuestionIndex >= activeQuestions.length - 1;
          if (knockoutReached || isLast) {
            return {
              ...state,
              phase: "FINISHED",
            };
          }
          const nextIndex = state.currentQuestionIndex + 1;
          const nextQuestion = activeQuestions[nextIndex];
          if (!nextQuestion) {
            return { ...state, phase: "FINISHED" };
          }
          return {
            ...state,
            phase: "QUESTION_ACTIVE",
            currentQuestionIndex: nextIndex,
            activeTeamId: state.teams[0]!.id,
            selections: {},
            eliminatedOptionIds: [],
            doublePointsTeamIds: [],
            timeLeftSeconds: nextQuestion.timeLimitSeconds,
            paused: false,
            tugOfWar: {
              ...tug,
              lockedTeamIds: [],
              lastWinnerTeamId: null,
              lastOutcome: null,
            },
          };
        }

        const isLast = state.currentQuestionIndex >= activeQuestions.length - 1;
        if (isLast) {
          return {
            ...state,
            phase: "FINISHED",
          };
        }
        if (state.dynamic === "collective_challenge") {
          const nextIndex = state.currentQuestionIndex + 1;
          const nextQuestion = activeQuestions[nextIndex];
          if (!nextQuestion) {
            return { ...state, phase: "FINISHED" };
          }
          return {
            ...state,
            phase: "QUESTION_ACTIVE",
            currentQuestionIndex: nextIndex,
            activeTeamId: state.teams[0]!.id,
            selections: {},
            eliminatedOptionIds: [],
            doublePointsTeamIds: [],
            timeLeftSeconds: nextQuestion.timeLimitSeconds,
            paused: false,
          };
        }
        if (state.dynamic === "gameshow_quiz") {
          const gs = getGameshowState(state);
          const completedCount = state.currentQuestionIndex + 1;
          const shouldTriggerBonus =
            gs.bonusInterval > 0 && completedCount % gs.bonusInterval === 0;
          if (shouldTriggerBonus) {
            return {
              ...state,
              phase: "SCOREBOARD",
              gameshow: {
                ...gs,
                pendingBonusRound: true,
                bonusCards: buildGameshowBonusCards(),
                bonusTeamId: resolveGameshowBonusTeamId(state),
                pickedCardId: null,
              },
            };
          }
        }
        if (
          (state.dynamic === "anagram" || state.dynamic === "unjumble") &&
          state.teams.length === 1
        ) {
          const nextIndex = state.currentQuestionIndex + 1;
          const nextQuestion = activeQuestions[nextIndex];
          if (!nextQuestion) {
            return { ...state, phase: "FINISHED" };
          }
          return {
            ...state,
            phase: "QUESTION_ACTIVE",
            currentQuestionIndex: nextIndex,
            activeTeamId: state.teams[0]!.id,
            selections: {},
            eliminatedOptionIds: [],
            doublePointsTeamIds: [],
            timeLeftSeconds: nextQuestion.timeLimitSeconds,
            paused: false,
            anagramState:
              state.dynamic === "anagram"
                ? buildAnagramState(
                    nextQuestion,
                    state.anagramHintAllowed ?? true,
                  )
                : state.anagramState,
            unjumbleState:
              state.dynamic === "unjumble"
                ? buildUnjumbleState(
                    nextQuestion,
                    state.unjumbleHintAllowed ?? true,
                    state.unjumbleAutoCheck ?? true,
                  )
                : state.unjumbleState,
          };
        }
        return {
          ...state,
          phase: "SCOREBOARD",
        };
      }

      if (state.phase === "SCOREBOARD") {
        const gs = getGameshowState(state);
        if (
          state.dynamic === "gameshow_quiz" &&
          gs.pendingBonusRound &&
          !gs.pickedCardId
        ) {
          return state;
        }
        const nextIndex = state.currentQuestionIndex + 1;
        const nextQuestion = activeQuestions[nextIndex];
        if (!nextQuestion) {
          return { ...state, phase: "FINISHED" };
        }
        const nextTurnTeam =
          state.turnMode === "turn_based" ||
          state.dynamic === "anagram" ||
          state.dynamic === "unjumble"
            ? state.teams[nextIndex % state.teams.length]
            : state.teams[0];

        return {
          ...state,
          phase: "QUESTION_ACTIVE",
          currentQuestionIndex: nextIndex,
          activeTeamId: nextTurnTeam?.id ?? state.teams[0]!.id,
          selections: {},
          eliminatedOptionIds: [],
          doublePointsTeamIds: [],
          timeLeftSeconds: nextQuestion.timeLimitSeconds,
          paused: false,
          anagramState:
            state.dynamic === "anagram"
              ? buildAnagramState(
                  nextQuestion,
                  state.anagramHintAllowed ?? true,
                )
              : state.anagramState,
          unjumbleState:
            state.dynamic === "unjumble"
              ? buildUnjumbleState(
                  nextQuestion,
                  state.unjumbleHintAllowed ?? true,
                  state.unjumbleAutoCheck ?? true,
                )
              : state.unjumbleState,
          gameshow:
            state.dynamic === "gameshow_quiz"
              ? {
                  ...gs,
                  pendingBonusRound: false,
                  bonusCards: [],
                  bonusTeamId: null,
                  pickedCardId: null,
                }
              : gs,
        };
      }

      return state;
    }

    case "FINISH_GAME": {
      if (state.phase === "LOBBY" || state.phase === "FINISHED") {
        return state;
      }
      if (
        state.phase === "QUESTION_ACTIVE" &&
        state.dynamic !== "memory_game" &&
        Object.keys(state.selections).length > 0
      ) {
        const revealed = revealCurrentQuestion(state);
        return {
          ...revealed,
          phase: "FINISHED",
          paused: false,
        };
      }
      return {
        ...state,
        phase: "FINISHED",
        paused: false,
      };
    }

    case "SET_OPEN_BOX_BONUS": {
      if (state.phase !== "LOBBY") return state;
      return { ...state, openBoxBonusEnabled: action.enabled };
    }

    case "OPEN_BOX_SELECT": {
      if (
        state.dynamic !== "open_the_box" ||
        state.phase !== "QUESTION_ACTIVE"
      ) {
        return state;
      }
      const board = getOpenBoxBoard(state);
      if (!board || board.activeBoxNumber !== null) {
        return state;
      }
      if (!Number.isInteger(action.boxNumber) || action.boxNumber < 1) {
        return state;
      }
      const box = board.boxes.find(
        (candidate) => candidate.boxNumber === action.boxNumber,
      );
      if (!box || box.opened) {
        return state;
      }
      const active = getPlayableQuestions(state);
      const questionIndex = active.findIndex((q) => q.id === box.questionId);
      const question = active[questionIndex];
      if (!question) {
        return state;
      }
      const teamIndex =
        board.currentTeamIndex % Math.max(1, state.teams.length);
      const team = state.teams[teamIndex] ?? state.teams[0];
      return {
        ...state,
        currentQuestionIndex: Math.max(0, questionIndex),
        activeTeamId: team?.id ?? state.activeTeamId,
        selections: {},
        eliminatedOptionIds: [],
        doublePointsTeamIds: [],
        timeLeftSeconds: question.timeLimitSeconds,
        paused: false,
        openBoxBoard: { ...board, activeBoxNumber: box.boxNumber },
      };
    }

    case "SET_MEMORY_PAIRS": {
      if (!MEMORY_GAME_PAIR_OPTIONS.includes(action.pairs as 4 | 6 | 8)) {
        return state;
      }
      return { ...state, memoryPairs: action.pairs };
    }

    case "MEMORY_FLIP_CARD": {
      const board = state.memoryBoard;
      if (!board || state.phase !== "QUESTION_ACTIVE" || board.hidePending) {
        return state;
      }
      const card = board.cards.find((c) => c.id === action.cardId);
      if (
        !card ||
        card.isFlipped ||
        card.isMatched ||
        board.flippedCardIds.length >= 2
      ) {
        return state;
      }

      const newFlipped = [...board.flippedCardIds, action.cardId];
      const updatedCards = board.cards.map((c) =>
        c.id === action.cardId ? { ...c, isFlipped: true } : c,
      );

      if (newFlipped.length < 2) {
        return {
          ...state,
          memoryBoard: { ...board, cards: updatedCards, flippedCardIds: newFlipped },
        };
      }

      // Two cards flipped — check for a match
      const [idA, idB] = newFlipped as [string, string];
      const cardA = updatedCards.find((c) => c.id === idA)!;
      const cardB = updatedCards.find((c) => c.id === idB)!;

      if (cardA.pairId === cardB.pairId) {
        // Match!
        const matchedCards = updatedCards.map((c) =>
          c.id === idA || c.id === idB ? { ...c, isMatched: true } : c,
        );
        const matchedPairIds = [...board.matchedPairIds, cardA.pairId];
        const totalPairs = matchedCards.length / 2;
        const isAllMatched = matchedPairIds.length >= totalPairs;

        // Award the active team
        const teamIdx = board.currentTeamIndex % state.teams.length;
        const updatedTeams = state.teams.map((t, i) =>
          i === teamIdx
            ? {
                ...t,
                score: t.score + 100,
                correctCount: t.correctCount + 1,
                streak: t.streak + 1,
              }
            : t,
        );

        const nextRecords = upsertMemoryQuestionRecord(
          state.questionRecords,
          state.questions,
          cardA.pairId,
          true,
        );

        return {
          ...state,
          phase: isAllMatched ? "FINISHED" : "QUESTION_ACTIVE",
          teams: updatedTeams,
          questionRecords: nextRecords,
          memoryBoard: {
            ...board,
            cards: matchedCards,
            flippedCardIds: [],
            matchedPairIds,
            // Keep same team on a match
          },
        };
      }

      // No match — record failed attempt and set hidePending so component schedules MEMORY_HIDE_CARDS
      const targetPairId =
        cardA.face === "question"
          ? cardA.pairId
          : cardB.face === "question"
            ? cardB.pairId
            : cardA.pairId;
      const nextRecords = upsertMemoryQuestionRecord(
        state.questionRecords,
        state.questions,
        targetPairId,
        false,
      );

      return {
        ...state,
        questionRecords: nextRecords,
        memoryBoard: {
          ...board,
          cards: updatedCards,
          flippedCardIds: newFlipped,
          hidePending: true,
        },
      };
    }

    case "MEMORY_HIDE_CARDS": {
      const board = state.memoryBoard;
      if (!board) return state;

      const hiddenCards = board.cards.map((c) =>
        board.flippedCardIds.includes(c.id) ? { ...c, isFlipped: false } : c,
      );
      const nextTeamIndex =
        (board.currentTeamIndex + 1) % Math.max(1, state.teams.length);

      return {
        ...state,
        memoryBoard: {
          ...board,
          cards: hiddenCards,
          flippedCardIds: [],
          hidePending: false,
          currentTeamIndex: nextTeamIndex,
        },
      };
    }

    case "SET_GAMESHOW_BONUS_INTERVAL": {
      if (state.phase !== "LOBBY") return state;
      if (action.bonusInterval !== 3 && action.bonusInterval !== 5) {
        return state;
      }
      return {
        ...state,
        gameshow: {
          ...getGameshowState(state),
          bonusInterval: action.bonusInterval,
        },
      };
    }

    case "GAMESHOW_PICK_BONUS": {
      if (state.dynamic !== "gameshow_quiz") return state;
      const gs = getGameshowState(state);
      if (!gs.pendingBonusRound || gs.pickedCardId) return state;
      const chosen = gs.bonusCards.find((c) => c.id === action.cardId);
      if (!chosen) return state;

      const targetTeamId =
        action.teamId && state.teams.some((t) => t.id === action.teamId)
          ? action.teamId
          : (gs.bonusTeamId ?? state.activeTeamId);

      let deltaPoints = 0;
      const nextMultiplierByTeamId = { ...gs.multiplierByTeamId };
      if (chosen.effect === "plus_300") {
        deltaPoints = 300;
      } else if (chosen.effect === "plus_500") {
        deltaPoints = 500;
      } else if (chosen.effect === "double_next" && targetTeamId) {
        nextMultiplierByTeamId[targetTeamId] = 2;
      }

      const updatedTeams =
        deltaPoints > 0 && targetTeamId
          ? state.teams.map((t) =>
              t.id === targetTeamId
                ? { ...t, score: t.score + deltaPoints }
                : t,
            )
          : state.teams;

      return {
        ...state,
        teams: updatedTeams,
        gameshow: {
          ...gs,
          bonusCards: gs.bonusCards.map((c) => ({ ...c, revealed: true })),
          multiplierByTeamId: nextMultiplierByTeamId,
          pickedCardId: chosen.id,
          bonusTeamId: targetTeamId ?? null,
          bonusRoundsCompleted: gs.bonusRoundsCompleted + 1,
          bonusPointsAwarded: gs.bonusPointsAwarded + deltaPoints,
        },
      };
    }

    case "SET_ANAGRAM_HINT_ALLOWED": {
      if (state.phase !== "LOBBY") return state;
      return { ...state, anagramHintAllowed: action.allowed };
    }

    case "ANAGRAM_PICK_TILE": {
      const anag = state.anagramState;
      if (
        state.dynamic !== "anagram" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !anag
      ) {
        return state;
      }
      const targetChars = extractAnagramChars(anag.targetText);
      if (anag.placedTileIds.length >= targetChars.length) {
        return state;
      }
      const tile = anag.tiles.find((t) => t.tileId === action.tileId);
      if (!tile || tile.used) {
        return state;
      }

      const nextPlaced = [...anag.placedTileIds, tile.tileId];
      const nextTiles = anag.tiles.map((t) =>
        t.tileId === tile.tileId ? { ...t, used: true } : t,
      );
      const nextState: MatchState = {
        ...state,
        anagramState: {
          ...anag,
          tiles: nextTiles,
          placedTileIds: nextPlaced,
          lastAttemptWrong: false,
        },
      };

      if (nextPlaced.length >= targetChars.length) {
        return evaluateAnagramSubmission(nextState);
      }
      return nextState;
    }

    case "ANAGRAM_REMOVE_TILE": {
      const anag = state.anagramState;
      if (
        state.dynamic !== "anagram" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !anag
      ) {
        return state;
      }
      if (
        action.slotIndex < 0 ||
        action.slotIndex >= anag.placedTileIds.length ||
        anag.lockedSlotIndices.includes(action.slotIndex)
      ) {
        return state;
      }
      const removedTileId = anag.placedTileIds[action.slotIndex]!;
      const nextPlaced = anag.placedTileIds.filter(
        (_, idx) => idx !== action.slotIndex,
      );
      const nextLocked = anag.lockedSlotIndices.map((idx) =>
        idx > action.slotIndex ? idx - 1 : idx,
      );
      return {
        ...state,
        anagramState: {
          ...anag,
          tiles: anag.tiles.map((t) =>
            t.tileId === removedTileId ? { ...t, used: false } : t,
          ),
          placedTileIds: nextPlaced,
          lockedSlotIndices: nextLocked,
          lastAttemptWrong: false,
        },
      };
    }

    case "ANAGRAM_CLEAR": {
      const anag = state.anagramState;
      if (
        state.dynamic !== "anagram" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !anag
      ) {
        return state;
      }
      const lockedSet = new Set(anag.lockedSlotIndices);
      const keptTileIds: string[] = [];
      const keptLocked: number[] = [];
      for (let i = 0; i < anag.placedTileIds.length; i += 1) {
        if (lockedSet.has(i) && keptTileIds.length === i) {
          keptTileIds.push(anag.placedTileIds[i]!);
          keptLocked.push(i);
        }
      }
      const keptSet = new Set(keptTileIds);
      return {
        ...state,
        anagramState: {
          ...anag,
          tiles: anag.tiles.map((t) => ({
            ...t,
            used: keptSet.has(t.tileId),
          })),
          placedTileIds: keptTileIds,
          lockedSlotIndices: keptLocked,
          lastAttemptWrong: false,
        },
      };
    }

    case "ANAGRAM_HINT": {
      const anag = state.anagramState;
      if (
        state.dynamic !== "anagram" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !anag ||
        !anag.hintAllowed
      ) {
        return state;
      }
      const targetChars = extractAnagramChars(anag.targetText);
      const nextSlotIndex = anag.placedTileIds.length;
      if (nextSlotIndex >= targetChars.length) {
        return state;
      }
      const expectedChar = targetChars[nextSlotIndex]!;
      const chosenTile = anag.tiles.find(
        (t) => !t.used && t.char.toUpperCase() === expectedChar.toUpperCase(),
      );
      if (!chosenTile) {
        const tileById = new Map(anag.tiles.map((t) => [t.tileId, t]));
        const lockedSet = new Set(anag.lockedSlotIndices);
        const reclaimSlotIdx = anag.placedTileIds.findIndex((id, idx) => {
          if (lockedSet.has(idx)) return false;
          const t = tileById.get(id);
          return t?.char.toUpperCase() === expectedChar.toUpperCase();
        });
        if (reclaimSlotIdx < 0) {
          return state;
        }
        const reclaimedId = anag.placedTileIds[reclaimSlotIdx]!;
        const spliced = anag.placedTileIds.filter(
          (_, idx) => idx !== reclaimSlotIdx,
        );
        const shiftedLocked = anag.lockedSlotIndices.map((idx) =>
          idx > reclaimSlotIdx ? idx - 1 : idx,
        );
        const newSlotIdx = spliced.length;
        const nextPlaced = [...spliced, reclaimedId];
        const nextState: MatchState = {
          ...state,
          anagramState: {
            ...anag,
            placedTileIds: nextPlaced,
            lockedSlotIndices: [...shiftedLocked, newSlotIdx],
            hintsUsed: anag.hintsUsed + 1,
            lastAttemptWrong: false,
          },
        };
        if (nextPlaced.length >= targetChars.length) {
          return evaluateAnagramSubmission(nextState);
        }
        return nextState;
      }

      const nextPlaced = [...anag.placedTileIds, chosenTile.tileId];
      const nextState: MatchState = {
        ...state,
        anagramState: {
          ...anag,
          tiles: anag.tiles.map((t) =>
            t.tileId === chosenTile.tileId ? { ...t, used: true } : t,
          ),
          placedTileIds: nextPlaced,
          lockedSlotIndices: [...anag.lockedSlotIndices, nextSlotIndex],
          hintsUsed: anag.hintsUsed + 1,
          lastAttemptWrong: false,
        },
      };
      if (nextPlaced.length >= targetChars.length) {
        return evaluateAnagramSubmission(nextState);
      }
      return nextState;
    }

    case "ANAGRAM_CHECK":
    case "ANAGRAM_SUBMIT": {
      return evaluateAnagramSubmission(state);
    }

    case "SET_SPEAKING_OPTIONS": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        speakingShuffleEnabled:
          action.shuffleEnabled ?? state.speakingShuffleEnabled ?? true,
        speakingTimerSeconds:
          action.timerSeconds !== undefined
            ? action.timerSeconds
            : (state.speakingTimerSeconds ?? null),
      };
    }

    case "SPEAKING_TOGGLE_HINT": {
      const sp = state.speakingState;
      if (
        state.dynamic !== "speaking_cards" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !sp
      ) {
        return state;
      }
      return {
        ...state,
        speakingState: {
          ...sp,
          cardFlipped: !sp.cardFlipped,
        },
      };
    }

    case "SPEAKING_RETURN_CARD": {
      const sp = state.speakingState;
      if (
        state.dynamic !== "speaking_cards" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !sp
      ) {
        return state;
      }
      const remainingCount = sp.deckOrder.length - sp.currentIndex;
      if (remainingCount <= 1) {
        return state;
      }
      const returnedId = sp.deckOrder[sp.currentIndex];
      if (!returnedId) return state;

      const before = sp.deckOrder.slice(0, sp.currentIndex);
      const after = sp.deckOrder.slice(sp.currentIndex + 1);
      const nextOrder = [...before, ...after, returnedId];
      const nextReturned = sp.returnedQuestionIds.includes(returnedId)
        ? sp.returnedQuestionIds
        : [...sp.returnedQuestionIds, returnedId];
      const nextTopQuestion = getPlayableQuestions(state).find(
        (q) => q.id === nextOrder[sp.currentIndex],
      );

      return {
        ...state,
        paused: false,
        timeLeftSeconds: sp.useTimer
          ? sp.timerSeconds
          : (nextTopQuestion?.timeLimitSeconds ?? state.timeLeftSeconds),
        speakingState: {
          ...sp,
          deckOrder: nextOrder,
          cardFlipped: false,
          returnedQuestionIds: nextReturned,
          timerExpired: false,
        },
      };
    }

    case "SPEAKING_SHUFFLE": {
      const sp = state.speakingState;
      if (
        state.dynamic !== "speaking_cards" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !sp
      ) {
        return state;
      }
      const prefix = sp.deckOrder.slice(0, sp.currentIndex);
      const remaining = sp.deckOrder.slice(sp.currentIndex);
      if (remaining.length <= 1) {
        return state;
      }
      const shuffledRemaining = shuffleArray(
        remaining,
        action.seedRandom ?? Math.random,
      );
      const nextOrder = [...prefix, ...shuffledRemaining];
      const nextTopQuestion = getPlayableQuestions(state).find(
        (q) => q.id === nextOrder[sp.currentIndex],
      );

      return {
        ...state,
        paused: false,
        timeLeftSeconds: sp.useTimer
          ? sp.timerSeconds
          : (nextTopQuestion?.timeLimitSeconds ?? state.timeLeftSeconds),
        speakingState: {
          ...sp,
          deckOrder: nextOrder,
          cardFlipped: false,
          timerExpired: false,
        },
      };
    }

    case "SPEAKING_DEAL_NEXT": {
      return advanceSpeakingCard(
        state,
        state.teams.length > 1 ? "correct" : "done",
      );
    }

    case "SPEAKING_MARK_RESULT": {
      const defaultOutcome = state.teams.length > 1 ? "correct" : "done";
      return advanceSpeakingCard(state, action.outcome ?? defaultOutcome);
    }

    case "SET_UNJUMBLE_OPTIONS": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        unjumbleHintAllowed:
          action.hintAllowed ?? state.unjumbleHintAllowed ?? true,
        unjumbleAutoCheck:
          action.autoCheck ?? state.unjumbleAutoCheck ?? true,
      };
    }

    case "UNJUMBLE_PICK_TOKEN": {
      const unj = state.unjumbleState;
      if (
        state.dynamic !== "unjumble" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !unj
      ) {
        return state;
      }
      const targetWords = tokenizeUnjumbleSentence(unj.targetSentence);
      if (unj.placedTokenIds.length >= targetWords.length) {
        return state;
      }
      const token = unj.tokens.find((t) => t.tokenId === action.tokenId);
      if (!token || token.used) {
        return state;
      }

      const nextPlaced = [...unj.placedTokenIds, token.tokenId];
      const nextTokens = unj.tokens.map((t) =>
        t.tokenId === token.tokenId ? { ...t, used: true } : t,
      );
      const nextState: MatchState = {
        ...state,
        unjumbleState: {
          ...unj,
          tokens: nextTokens,
          placedTokenIds: nextPlaced,
          lastError: false,
        },
      };
      if (unj.autoCheck && nextPlaced.length >= targetWords.length) {
        return evaluateUnjumbleSubmission(nextState);
      }
      return nextState;
    }

    case "UNJUMBLE_REMOVE_TOKEN": {
      const unj = state.unjumbleState;
      if (
        state.dynamic !== "unjumble" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !unj
      ) {
        return state;
      }
      if (
        action.slotIndex < 0 ||
        action.slotIndex >= unj.placedTokenIds.length ||
        unj.lockedSlotIndices.includes(action.slotIndex)
      ) {
        return state;
      }
      const removedId = unj.placedTokenIds[action.slotIndex]!;
      const nextPlaced = unj.placedTokenIds.filter(
        (_, idx) => idx !== action.slotIndex,
      );
      const nextLocked = unj.lockedSlotIndices.map((idx) =>
        idx > action.slotIndex ? idx - 1 : idx,
      );
      return {
        ...state,
        unjumbleState: {
          ...unj,
          tokens: unj.tokens.map((t) =>
            t.tokenId === removedId ? { ...t, used: false } : t,
          ),
          placedTokenIds: nextPlaced,
          lockedSlotIndices: nextLocked,
          lastError: false,
        },
      };
    }

    case "UNJUMBLE_CLEAR": {
      const unj = state.unjumbleState;
      if (
        state.dynamic !== "unjumble" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !unj
      ) {
        return state;
      }
      const lockedSet = new Set(unj.lockedSlotIndices);
      const keptIds: string[] = [];
      const keptLocked: number[] = [];
      for (let i = 0; i < unj.placedTokenIds.length; i += 1) {
        if (lockedSet.has(i) && keptIds.length === i) {
          keptIds.push(unj.placedTokenIds[i]!);
          keptLocked.push(i);
        }
      }
      const keptSet = new Set(keptIds);
      return {
        ...state,
        unjumbleState: {
          ...unj,
          tokens: unj.tokens.map((t) => ({
            ...t,
            used: keptSet.has(t.tokenId),
          })),
          placedTokenIds: keptIds,
          lockedSlotIndices: keptLocked,
          lastError: false,
        },
      };
    }

    case "UNJUMBLE_HINT": {
      const unj = state.unjumbleState;
      if (
        state.dynamic !== "unjumble" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !unj ||
        !unj.hintAllowed
      ) {
        return state;
      }
      const targetWords = tokenizeUnjumbleSentence(unj.targetSentence);
      const lockedSet = new Set(unj.lockedSlotIndices);
      let hintSlotIdx = 0;
      while (hintSlotIdx < targetWords.length && lockedSet.has(hintSlotIdx)) {
        hintSlotIdx += 1;
      }
      if (hintSlotIdx >= targetWords.length) {
        return state;
      }

      const expectedWord = targetWords[hintSlotIdx]!;
      const tokenById = new Map(unj.tokens.map((t) => [t.tokenId, t]));
      let chosenToken = unj.tokens.find(
        (t) => !t.used && t.text.toUpperCase() === expectedWord,
      );

      let nextPlaced = unj.placedTokenIds.slice(0, hintSlotIdx);
      const discardedUnlocked = unj.placedTokenIds.slice(hintSlotIdx);

      if (!chosenToken) {
        const stolenIdx = discardedUnlocked.findIndex(
          (id) => tokenById.get(id)?.text.toUpperCase() === expectedWord,
        );
        if (stolenIdx >= 0) {
          chosenToken = tokenById.get(discardedUnlocked[stolenIdx]!);
        }
      }
      if (!chosenToken) {
        return state;
      }

      nextPlaced = [...nextPlaced, chosenToken.tokenId];
      const nextPlacedSet = new Set(nextPlaced);
      const nextState: MatchState = {
        ...state,
        unjumbleState: {
          ...unj,
          tokens: unj.tokens.map((t) => ({
            ...t,
            used: nextPlacedSet.has(t.tokenId),
          })),
          placedTokenIds: nextPlaced,
          lockedSlotIndices: [...unj.lockedSlotIndices, hintSlotIdx],
          hintsUsed: unj.hintsUsed + 1,
          lastError: false,
        },
      };

      if (unj.autoCheck && nextPlaced.length >= targetWords.length) {
        return evaluateUnjumbleSubmission(nextState);
      }
      return nextState;
    }

    case "UNJUMBLE_CHECK": {
      return evaluateUnjumbleSubmission(state);
    }

    case "SET_FLASHCARDS_OPTIONS": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        flashCardsShuffleEnabled:
          action.shuffleEnabled ?? state.flashCardsShuffleEnabled ?? true,
        flashCardsInvertSides:
          action.invertSides ?? state.flashCardsInvertSides ?? false,
      };
    }

    case "FLASHCARD_FLIP": {
      const fc = state.flashCardsState;
      if (
        state.dynamic !== "flash_cards" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !fc
      ) {
        return state;
      }
      const nextFlipped = !fc.isFlipped;
      return {
        ...state,
        flashCardsState: {
          ...fc,
          isFlipped: nextFlipped,
          flippedOnceOnCurrent: fc.flippedOnceOnCurrent || nextFlipped,
        },
      };
    }

    case "FLASHCARD_MARK_KNOWN": {
      return applyFlashcardDecision(state, "known");
    }

    case "FLASHCARD_MARK_REVIEW": {
      return applyFlashcardDecision(state, "review");
    }

    case "FLASHCARD_UNDO": {
      const fc = state.flashCardsState;
      if (
        state.dynamic !== "flash_cards" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !fc ||
        fc.undoStack.length === 0
      ) {
        return state;
      }
      const prevSnapshot = fc.undoStack[fc.undoStack.length - 1]!;
      return {
        ...state,
        questionRecords: prevSnapshot.questionRecords,
        flashCardsState: {
          ...fc,
          queueQuestionIds: prevSnapshot.queueQuestionIds,
          masteredQuestionIds: prevSnapshot.masteredQuestionIds,
          reviewCounts: prevSnapshot.reviewCounts,
          isFlipped: false,
          flippedOnceOnCurrent: false,
          undoStack: fc.undoStack.slice(0, -1),
        },
      };
    }

    case "SET_WHEEL_OPTIONS": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        wheelRemoveAfterSpin:
          action.removeAfterSpin ?? state.wheelRemoveAfterSpin ?? true,
        wheelMaxSpins:
          action.maxSpins !== undefined
            ? action.maxSpins
            : (state.wheelMaxSpins ?? null),
      };
    }

    case "WHEEL_SPIN_START": {
      const wheel = state.wheelState;
      if (
        state.dynamic !== "spin_the_wheel" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !wheel ||
        wheel.spinning ||
        wheel.selectedQuestionId !== null ||
        wheel.remainingQuestionIds.length === 0
      ) {
        return state;
      }
      const rand = action.seedRandom ?? Math.random;
      const total = wheel.remainingQuestionIds.length;
      const sliceIndex = Math.floor(rand() * total) % total;
      const pickedId = wheel.remainingQuestionIds[sliceIndex]!;
      const targetDeg = computeWheelTargetRotation(
        sliceIndex,
        total,
        wheel.rotationDeg,
        5,
      );
      return {
        ...state,
        paused: false,
        wheelState: {
          ...wheel,
          selectedQuestionId: pickedId,
          spinning: true,
          rotationDeg: targetDeg,
        },
      };
    }

    case "WHEEL_SPIN_COMPLETE": {
      const wheel = state.wheelState;
      if (
        state.dynamic !== "spin_the_wheel" ||
        state.phase !== "QUESTION_ACTIVE" ||
        !wheel ||
        !wheel.spinning ||
        !wheel.selectedQuestionId
      ) {
        return state;
      }
      const question = getPlayableQuestions(state).find(
        (q) => q.id === wheel.selectedQuestionId,
      );
      return {
        ...state,
        selections: {},
        eliminatedOptionIds: [],
        doublePointsTeamIds: [],
        timeLeftSeconds: question?.timeLimitSeconds ?? 30,
        paused: false,
        wheelState: {
          ...wheel,
          spinning: false,
        },
      };
    }

    default:
      return state;
  }
}

function upsertMemoryQuestionRecord(
  existingRecords: readonly QuestionOutcomeRecord[],
  questions: readonly EditableDeckQuestion[],
  questionId: string,
  isCorrect: boolean,
): QuestionOutcomeRecord[] {
  const existingIdx = existingRecords.findIndex(
    (rec) => rec.questionId === questionId,
  );
  if (existingIdx >= 0) {
    return existingRecords.map((rec, idx) =>
      idx === existingIdx
        ? {
            ...rec,
            totalAnswers: rec.totalAnswers + 1,
            correctAnswers: rec.correctAnswers + (isCorrect ? 1 : 0),
          }
        : rec,
    );
  }
  const question = questions.find((q) => q.id === questionId);
  if (!question) {
    return [...existingRecords];
  }
  return [
    ...existingRecords,
    {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: 1,
      correctAnswers: isCorrect ? 1 : 0,
    },
  ];
}

function shuffleArray<T>(arr: T[], rand: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function buildMemoryBoard(
  questions: readonly EditableDeckQuestion[],
  pairCount: number,
  rand: () => number = Math.random,
): MemoryBoardState {
  const active = questions.filter((q) => q.enabled && q.type !== "true_false");
  const count = Math.min(pairCount, active.length);
  const selected = shuffleArray([...active], rand).slice(0, count);

  const cards: MemoryCard[] = [];
  for (const q of selected) {
    const pairId = q.id;
    const answerOption = q.options.find((o) => o.id === q.correctOptionId);
    cards.push({
      id: `${pairId}__q`,
      pairId,
      face: "question",
      text: q.prompt,
      isFlipped: false,
      isMatched: false,
    });
    cards.push({
      id: `${pairId}__a`,
      pairId,
      face: "answer",
      text: answerOption?.text ?? q.correctOptionId,
      isFlipped: false,
      isMatched: false,
    });
  }

  return {
    cards: shuffleArray(cards, rand),
    flippedCardIds: [],
    matchedPairIds: [],
    currentTeamIndex: 0,
    hidePending: false,
  };
}

export function getMemoryBoard(state: MatchState): MemoryBoardState | null {
  return state.memoryBoard ?? null;
}

export function buildOpenBoxBoard(
  questions: readonly EditableDeckQuestion[],
  includeBonusBoxes: boolean,
  rand: () => number = Math.random,
): OpenBoxBoardState {
  const active = questions.filter((q) => q.enabled);
  const selected = shuffleArray([...active], rand).slice(0, OPEN_BOX_MAX_BOXES);

  const boxes: OpenBoxEntry[] = selected.map((question, idx) => ({
    boxNumber: idx + 1,
    questionId: question.id,
    bonusType: "none",
    opened: false,
  }));

  const targetBonusCount = includeBonusBoxes
    ? Math.max(selected.length >= 5 ? 1 : 0, Math.round(selected.length * 0.2))
    : 0;
  const bonusSlots = shuffleArray(
    boxes.map((_, idx) => idx),
    rand,
  ).slice(0, Math.min(targetBonusCount, boxes.length));
  bonusSlots.forEach((slotIdx, order) => {
    boxes[slotIdx] = {
      ...boxes[slotIdx]!,
      bonusType: order % 2 === 0 ? "plus_200" : "double",
    };
  });

  return {
    boxes,
    activeBoxNumber: null,
    currentTeamIndex: 0,
  };
}

export function getOpenBoxBoard(
  state: MatchState,
): OpenBoxBoardState | null {
  return state.openBoxBoard ?? null;
}

export function getActiveOpenBox(state: MatchState): OpenBoxEntry | null {
  const board = getOpenBoxBoard(state);
  if (!board || board.activeBoxNumber === null) {
    return null;
  }
  return (
    board.boxes.find((box) => box.boxNumber === board.activeBoxNumber) ?? null
  );
}

export function buildGameSessionSummary(
  state: MatchState,
  completedAt: Date = new Date(),
): GameSessionSummary {
  const activeQuestions = getPlayableQuestions(state);
  const isMemory = state.dynamic === "memory_game";
  const isOpenBox = state.dynamic === "open_the_box";
  const isWheel = state.dynamic === "spin_the_wheel";
  const boardPairIds =
    isMemory && state.memoryBoard
      ? new Set(state.memoryBoard.cards.map((card) => card.pairId))
      : null;
  const openBoxQuestionIds =
    isOpenBox && state.openBoxBoard
      ? new Set(state.openBoxBoard.boxes.map((box) => box.questionId))
      : null;
  const wheelQuestionIds =
    isWheel && state.wheelState
      ? new Set(state.wheelState.initialQuestionIds)
      : null;
  const statsQuestions =
    boardPairIds && boardPairIds.size > 0
      ? activeQuestions.filter((q) => boardPairIds.has(q.id))
      : openBoxQuestionIds && openBoxQuestionIds.size > 0
        ? activeQuestions.filter((q) => openBoxQuestionIds.has(q.id))
        : wheelQuestionIds && wheelQuestionIds.size > 0
          ? activeQuestions.filter((q) => wheelQuestionIds.has(q.id))
          : activeQuestions;
  const recordsById = new Map(
    state.questionRecords.map((rec) => [rec.questionId, rec]),
  );

  const questionStats = statsQuestions.map((question) => {
    const rec = recordsById.get(question.id);
    const totalAnswers = rec?.totalAnswers ?? 0;
    const correctAnswers = rec?.correctAnswers ?? 0;
    const accuracyPercent =
      totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;

    return {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers,
      correctAnswers,
      accuracyPercent,
      ...(rec?.optionCounts ? { optionCounts: rec.optionCounts } : {}),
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

  const isCollective = state.dynamic === "collective_challenge";
  const isSpeakingSingleTeam =
    state.dynamic === "speaking_cards" && state.teams.length <= 1;
  const isFlashCards = state.dynamic === "flash_cards";
  const isTugOfWar = state.dynamic === "tug_of_war";
  const tug = getTugOfWarState(state);

  const sortedTeams = [...state.teams].sort((a, b) => {
    if (isTugOfWar && tug.position !== 0) {
      const winnerId =
        tug.position < 0 ? state.teams[0]?.id : state.teams[1]?.id;
      if (a.id === winnerId && b.id !== winnerId) return -1;
      if (b.id === winnerId && a.id !== winnerId) return 1;
    }
    if (b.score !== a.score) return b.score - a.score;
    return b.correctCount - a.correctCount;
  });

  const teamRankings = sortedTeams.map((team, idx) => {
    const prev = idx > 0 ? sortedTeams[idx - 1] : undefined;
    const isTiedWithPrev =
      prev &&
      !(isTugOfWar && tug.position !== 0) &&
      prev.score === team.score &&
      prev.correctCount === team.correctCount;
    return {
      rank: isTiedWithPrev ? 1 : idx + 1,
      teamName: team.name,
      score: team.score,
      correctCount: team.correctCount,
    };
  });

  // Preserve tied ranks properly across consecutive ties
  for (let i = 1; i < sortedTeams.length; i += 1) {
    const current = sortedTeams[i]!;
    const prev = sortedTeams[i - 1]!;
    if (
      !(isTugOfWar && tug.position !== 0) &&
      current.score === prev.score &&
      current.correctCount === prev.correctCount
    ) {
      teamRankings[i]!.rank = teamRankings[i - 1]!.rank;
    }
  }

  const durationSeconds = state.startedAtMs
    ? Math.max(
        0,
        Math.round((completedAt.getTime() - state.startedAtMs) / 1000),
      )
    : 0;

  return GameSessionSummarySchema.parse({
    sessionId: state.sessionId,
    deckId: state.deckId,
    lessonId: state.lessonId,
    lessonTitle: state.lessonTitle,
    ...(state.subject ? { subject: state.subject } : {}),
    ...(state.grade ? { grade: state.grade } : {}),
    ...pickDeckLanguages(state),
    bnccCodes: state.bnccCodes,
    mode: state.mode,
    dynamic: state.dynamic,
    totalParticipants:
      isCollective || isSpeakingSingleTeam || isFlashCards
        ? 1
        : state.teams.length,
    overallAccuracy,
    questionStats,
    ...(isCollective || isSpeakingSingleTeam || isFlashCards
      ? {}
      : { teamRankings }),
    ...(isTugOfWar
      ? {
          tugOfWar: {
            position: tug.position,
            targetPulls: tug.targetPulls,
          },
        }
      : {}),
    ...(state.dynamic === "gameshow_quiz"
      ? {
          gameshow: {
            bonusPointsAwarded: getGameshowState(state).bonusPointsAwarded,
            bonusRoundsCompleted: getGameshowState(state).bonusRoundsCompleted,
          },
        }
      : {}),
    completedAt: completedAt.toISOString(),
    durationSeconds,
  });
}

export type ArenaKeyboardCommand =
  | { kind: "SELECT_OPTION"; optionId: OptionId; teamIndex?: 0 | 1 }
  | { kind: "OPEN_BOX"; boxNumber: number }
  | { kind: "TOGGLE_PAUSE" }
  | { kind: "REVEAL_ANSWER" }
  | { kind: "ADVANCE_STEP" }
  | { kind: "TOGGLE_READ_ALOUD" }
  | { kind: "TOGGLE_MUTE" }
  | { kind: "TOGGLE_FULLSCREEN" }
  | { kind: "SPEAKING_TOGGLE_HINT" }
  | { kind: "SPEAKING_NEXT_CARD" }
  | { kind: "FLASHCARD_FLIP" }
  | { kind: "FLASHCARD_MARK_KNOWN" }
  | { kind: "FLASHCARD_MARK_REVIEW" }
  | { kind: "WHEEL_SPIN_START" }
  | null;

const KEY_TO_OPTION: Record<string, OptionId> = {
  "1": "A",
  "2": "B",
  "3": "C",
  "4": "D",
};

const TUG_RIGHT_KEY_TO_OPTION: Record<string, OptionId> = {
  "7": "A",
  "8": "B",
  "9": "C",
  "0": "D",
  q: "A",
  w: "B",
  e: "C",
  r: "D",
};

export function mapArenaKeyToCommand(
  key: string,
  state: MatchState,
): ArenaKeyboardCommand {
  if (state.dynamic === "anagram" && state.phase === "QUESTION_ACTIVE") {
    return null;
  }

  const normalized = key.toLowerCase();
  if (normalized === "m") {
    return { kind: "TOGGLE_MUTE" };
  }
  if (normalized === "f") {
    return { kind: "TOGGLE_FULLSCREEN" };
  }

  if (normalized === "l") {
    return { kind: "TOGGLE_READ_ALOUD" };
  }

  if (state.dynamic === "memory_game") {
    return null;
  }

  if (state.dynamic === "flash_cards") {
    if (state.phase === "QUESTION_ACTIVE") {
      if (key === " ") {
        return { kind: "FLASHCARD_FLIP" };
      }
      if (key === "1" || key === "ArrowRight") {
        return { kind: "FLASHCARD_MARK_KNOWN" };
      }
      if (key === "2" || key === "ArrowLeft") {
        return { kind: "FLASHCARD_MARK_REVIEW" };
      }
    }
    return null;
  }

  if (state.dynamic === "speaking_cards") {
    if (state.phase === "QUESTION_ACTIVE") {
      if (key === "Enter") {
        return { kind: "SPEAKING_TOGGLE_HINT" };
      }
      if (key === " " || key === "ArrowRight") {
        return { kind: "SPEAKING_NEXT_CARD" };
      }
      if (normalized === "p" && state.speakingState?.useTimer) {
        return { kind: "TOGGLE_PAUSE" };
      }
    }
    return null;
  }

  if (state.dynamic === "open_the_box") {
    const board = getOpenBoxBoard(state);
    const awaitingPick = !board || board.activeBoxNumber === null;
    if (awaitingPick) {
      if (
        state.phase === "QUESTION_ACTIVE" &&
        /^[1-9]$/.test(key) &&
        board?.boxes.some((box) => box.boxNumber === Number(key) && !box.opened)
      ) {
        return { kind: "OPEN_BOX", boxNumber: Number(key) };
      }
      return null;
    }
  }

  if (state.dynamic === "spin_the_wheel") {
    const wheel = getWheelState(state);
    const awaitingSpin = !wheel || wheel.selectedQuestionId === null || wheel.spinning;
    if (awaitingSpin) {
      if (
        state.phase === "QUESTION_ACTIVE" &&
        wheel &&
        !wheel.spinning &&
        wheel.selectedQuestionId === null &&
        key === " "
      ) {
        return { kind: "WHEEL_SPIN_START" };
      }
      return null;
    }
  }

  if (state.phase === "QUESTION_ACTIVE") {
    const leftOptionId = KEY_TO_OPTION[key];
    if (leftOptionId) {
      return state.dynamic === "tug_of_war"
        ? { kind: "SELECT_OPTION", optionId: leftOptionId, teamIndex: 0 }
        : { kind: "SELECT_OPTION", optionId: leftOptionId };
    }
    if (state.dynamic === "tug_of_war") {
      const rightOptionId = TUG_RIGHT_KEY_TO_OPTION[normalized];
      if (rightOptionId) {
        return { kind: "SELECT_OPTION", optionId: rightOptionId, teamIndex: 1 };
      }
    }
    if (key === " ") {
      const hasSelections = Object.keys(state.selections).length > 0;
      return hasSelections && state.dynamic !== "tug_of_war"
        ? { kind: "REVEAL_ANSWER" }
        : { kind: "TOGGLE_PAUSE" };
    }
    if (normalized === "p") {
      return { kind: "TOGGLE_PAUSE" };
    }
  }

  if (
    key === "ArrowRight" &&
    (state.phase === "REVEAL_ANSWER" || state.phase === "SCOREBOARD")
  ) {
    if (
      state.phase === "SCOREBOARD" &&
      state.dynamic === "gameshow_quiz" &&
      getGameshowState(state).pendingBonusRound &&
      !getGameshowState(state).pickedCardId
    ) {
      return null;
    }
    return { kind: "ADVANCE_STEP" };
  }

  return null;
}

export const ALLOWED_TIME_LIMITS: readonly TimeLimitSeconds[] = [
  15, 20, 30, 45, 60,
];

import {
  GameSessionSummarySchema,
  type CanonicalLessonSource,
  type GameQuestion,
  type GameSessionSummary,
  type OptionId,
  type PublicGameSession,
  type TimeLimitSeconds,
} from "@lousa-viva/contracts/schemas";

export type GameMode = "teams_board" | "qr_live";
export type GameDynamic =
  | "team_battle"
  | "classic"
  | "collective_challenge"
  | "tug_of_war"
  | "memory_game"
  | "gameshow_quiz"
  | "open_the_box";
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
}

export interface QuestionOutcomeRecord {
  questionId: string;
  prompt: string;
  correctOptionId: OptionId;
  explanation?: string;
  bnccCode?: string;
  totalAnswers: number;
  correctAnswers: number;
}

export interface MatchState {
  sessionId: string;
  deckId: string;
  lessonId: string;
  lessonTitle: string;
  subject?: string;
  grade?: string;
  bnccCodes: string[];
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
          | "bnccCode"
        >
      >;
    }
  | { type: "ADD_QUESTION"; question?: Partial<GameQuestion> }
  | { type: "DUPLICATE_QUESTION"; questionId: string }
  | { type: "DELETE_QUESTION"; questionId: string }
  | { type: "SHUFFLE_QUESTIONS"; seedRandom?: () => number }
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
  | { type: "OPEN_BOX_SELECT"; boxNumber: number };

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
  const activeCount = getActiveQuestions(state.questions).length;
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

export function createInitialMatchState(session: PublicGameSession): MatchState {
  const teams = buildTeamList(4);
  const questions: EditableDeckQuestion[] = session.gameDeck.questions.map((q) => ({
    ...q,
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
    bnccCodes: session.gameDeck.metadata.bnccCodes,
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
  };
}

export function getActiveQuestions(
  questions: readonly EditableDeckQuestion[],
): EditableDeckQuestion[] {
  return questions.filter((q) => q.enabled);
}

export function resetMatchStateToLobby(state: MatchState): MatchState {
  const active = getActiveQuestions(state.questions);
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
  };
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
  const active = getActiveQuestions(state.questions);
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
  if (state.turnMode === "turn_based" || state.dynamic === "open_the_box") {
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

  const updatedTeams = state.teams.map((team) => {
    if (!competingIds.has(team.id)) {
      return team;
    }
    const chosenOption = state.selections[team.id];
    if (!chosenOption) {
      return { ...team, streak: 0 };
    }

    totalAnswers += 1;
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

  const record: QuestionOutcomeRecord = {
    questionId: question.id,
    prompt: question.prompt,
    correctOptionId: question.correctOptionId,
    ...(question.explanation ? { explanation: question.explanation } : {}),
    ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
    totalAnswers,
    correctAnswers,
  };

  return {
    ...state,
    phase: "REVEAL_ANSWER",
    paused: false,
    teams: updatedTeams,
    gameshow: nextGameshow,
    questionRecords: [...state.questionRecords, record],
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
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: Object.keys(nextSelections).length,
      correctAnswers: 1,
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
    const record: QuestionOutcomeRecord = {
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers: Object.keys(nextSelections).length,
      correctAnswers: 0,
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
      const activeCount = getActiveQuestions(state.questions).length;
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
                : buildTeamList(Math.max(2, state.teams.length), state.teams);
      return {
        ...state,
        dynamic: action.dynamic,
        teams: nextTeams,
        activeTeamId: nextTeams[0]!.id,
        selections: {},
        turnMode:
          action.dynamic === "open_the_box"
            ? "turn_based"
            : state.turnMode,
        memoryPairs:
          action.dynamic === "memory_game"
            ? resolveDefaultMemoryPairs(activeCount)
            : state.memoryPairs,
        gameshow: createDefaultGameshowState(
          getGameshowState(state).bonusInterval,
        ),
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
      if (state.dynamic === "open_the_box") {
        const obTeams = buildTeamList(action.count, state.teams, 1);
        return {
          ...state,
          teams: obTeams,
          activeTeamId: obTeams[0]!.id,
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
          q.id === action.questionId ? { ...q, ...action.patch } : q,
        ),
      };
    }

    case "ADD_QUESTION": {
      if (state.phase !== "LOBBY") return state;
      const newId = buildNewCustomQuestionId(state.questions.map((q) => q.id));
      const newQuestion: EditableDeckQuestion = {
        id: newId,
        type: action.question?.type ?? "multiple_choice",
        prompt: action.question?.prompt ?? "Nova pergunta da aula",
        options: action.question?.options ?? [
          { id: "A", text: "Alternativa A" },
          { id: "B", text: "Alternativa B" },
          { id: "C", text: "Alternativa C" },
          { id: "D", text: "Alternativa D" },
        ],
        correctOptionId: action.question?.correctOptionId ?? "A",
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
      const source = state.questions[targetIndex]!;
      const cloneId = buildNewCustomQuestionId(state.questions.map((q) => q.id));
      const cloned: EditableDeckQuestion = {
        ...source,
        id: cloneId,
        options: source.options.map((opt) => ({ ...opt })),
        prompt: `${source.prompt} (Cópia)`,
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

    case "START_GAME": {
      const active = getActiveQuestions(state.questions);
      if (active.length === 0) {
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

      return {
        ...state,
        phase: "QUESTION_ACTIVE",
        teams: resetTeams,
        currentQuestionIndex: 0,
        activeTeamId: resetTeams[0]!.id,
        selections: {},
        eliminatedOptionIds: [],
        doublePointsTeamIds: [],
        timeLeftSeconds: active[0]!.timeLimitSeconds,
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
      if (
        state.phase !== "QUESTION_ACTIVE" ||
        state.paused ||
        state.dynamic === "memory_game" ||
        (state.dynamic === "open_the_box" &&
          getOpenBoxBoard(state)?.activeBoxNumber == null)
      ) {
        return state;
      }
      if (state.timeLeftSeconds <= 1) {
        return revealCurrentQuestion({ ...state, timeLeftSeconds: 0 });
      }
      return { ...state, timeLeftSeconds: state.timeLeftSeconds - 1 };
    }

    case "REVEAL_ANSWER": {
      if (state.dynamic === "memory_game") {
        return state;
      }
      return revealCurrentQuestion(state);
    }

    case "ADVANCE_STEP": {
      const activeQuestions = getActiveQuestions(state.questions);
      if (state.phase === "REVEAL_ANSWER") {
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
          state.turnMode === "turn_based"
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
      const active = getActiveQuestions(state.questions);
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
  const active = questions.filter((q) => q.enabled);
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
  const activeQuestions = getActiveQuestions(state.questions);
  const isMemory = state.dynamic === "memory_game";
  const isOpenBox = state.dynamic === "open_the_box";
  const boardPairIds =
    isMemory && state.memoryBoard
      ? new Set(state.memoryBoard.cards.map((card) => card.pairId))
      : null;
  const openBoxQuestionIds =
    isOpenBox && state.openBoxBoard
      ? new Set(state.openBoxBoard.boxes.map((box) => box.questionId))
      : null;
  const statsQuestions = boardPairIds && boardPairIds.size > 0
    ? activeQuestions.filter((q) => boardPairIds.has(q.id))
    : openBoxQuestionIds && openBoxQuestionIds.size > 0
      ? activeQuestions.filter((q) => openBoxQuestionIds.has(q.id))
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
    bnccCodes: state.bnccCodes,
    mode: state.mode,
    dynamic: state.dynamic,
    totalParticipants: isCollective ? 1 : state.teams.length,
    overallAccuracy,
    questionStats,
    ...(isCollective ? {} : { teamRankings }),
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
  | { kind: "TOGGLE_MUTE" }
  | { kind: "TOGGLE_FULLSCREEN" }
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
  const normalized = key.toLowerCase();
  if (normalized === "m") {
    return { kind: "TOGGLE_MUTE" };
  }
  if (normalized === "f") {
    return { kind: "TOGGLE_FULLSCREEN" };
  }

  if (state.dynamic === "memory_game") {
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

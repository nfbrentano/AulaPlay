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
export type GameDynamic = "team_battle" | "classic" | "collective_challenge";
export type AnswerTurnMode = "simultaneous" | "turn_based";
export type MatchPhase =
  | "LOBBY"
  | "QUESTION_ACTIVE"
  | "REVEAL_ANSWER"
  | "SCOREBOARD"
  | "FINISHED";

export interface TeamPreset {
  id: string;
  name: string;
  color: string;
}

export const TEAM_PRESETS: readonly TeamPreset[] = [
  { id: "team_1", name: "Equipe Azul", color: "#1D4ED8" },
  { id: "team_2", name: "Equipe Verde", color: "#047857" },
  { id: "team_3", name: "Equipe Amarela", color: "#B45309" },
  { id: "team_4", name: "Equipe Vermelha", color: "#B91C1C" },
  { id: "team_5", name: "Equipe Roxa", color: "#6D28D9" },
  { id: "team_6", name: "Equipe Laranja", color: "#C2410C" },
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
}

export type GameAction =
  | { type: "SET_DYNAMIC"; dynamic: GameDynamic }
  | { type: "SET_TURN_MODE"; turnMode: AnswerTurnMode }
  | { type: "SET_TEAM_COUNT"; count: number }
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
  | { type: "CLEAR_SELECTION"; teamId?: string }
  | { type: "ADD_TIME"; seconds?: number }
  | { type: "ACTIVATE_WILDCARD_5050"; teamId: string }
  | { type: "ACTIVATE_WILDCARD_2X"; teamId: string }
  | { type: "TOGGLE_PAUSE" }
  | { type: "TICK_TIMER" }
  | { type: "REVEAL_ANSWER" }
  | { type: "ADVANCE_STEP" };

function buildTeamList(count: number, existingTeams: TeamState[] = []): TeamState[] {
  const clamped = Math.max(2, Math.min(6, count));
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
  if (state.turnMode === "turn_based") {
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

  const competing = getCompetingTeams(state);
  const competingIds = new Set(competing.map((t) => t.id));
  const speedBonus =
    state.dynamic === "classic" && question.timeLimitSeconds > 0
      ? Math.round((state.timeLeftSeconds / question.timeLimitSeconds) * 250)
      : 0;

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
    const multiplier =
      state.dynamic === "team_battle" &&
      state.doublePointsTeamIds.includes(team.id)
        ? 2
        : 1;
    const earned = (question.points + speedBonus + streakBonus) * multiplier;

    return {
      ...team,
      score: team.score + earned,
      correctCount: team.correctCount + 1,
      streak: nextStreak,
    };
  });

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
    questionRecords: [...state.questionRecords, record],
  };
}

export function gameReducer(state: MatchState, action: GameAction): MatchState {
  switch (action.type) {
    case "SET_DYNAMIC": {
      if (state.phase !== "LOBBY") return state;
      return {
        ...state,
        dynamic: action.dynamic,
        activeTeamId: state.teams[0]!.id,
        selections: {},
      };
    }

    case "SET_TURN_MODE": {
      if (state.phase !== "LOBBY") return state;
      return { ...state, turnMode: action.turnMode };
    }

    case "SET_TEAM_COUNT": {
      if (state.phase !== "LOBBY") return state;
      const nextTeams = buildTeamList(action.count, state.teams);
      return {
        ...state,
        teams: nextTeams,
        activeTeamId: nextTeams[0]!.id,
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
      const resetTeams = state.teams.map((team) => ({
        ...team,
        score: 0,
        correctCount: 0,
        streak: 0,
        used5050: false,
        used2x: false,
      }));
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
      if (state.phase !== "QUESTION_ACTIVE") return state;
      const delta = action.seconds ?? 15;
      if (!Number.isFinite(delta) || delta <= 0) return state;
      return {
        ...state,
        timeLeftSeconds: Math.min(180, state.timeLeftSeconds + Math.round(delta)),
      };
    }

    case "SELECT_TEAM_OPTION": {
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
        state.dynamic !== "team_battle"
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
        state.dynamic !== "team_battle"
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

    case "TOGGLE_PAUSE": {
      if (state.phase !== "QUESTION_ACTIVE") return state;
      return { ...state, paused: !state.paused };
    }

    case "TICK_TIMER": {
      if (state.phase !== "QUESTION_ACTIVE" || state.paused) {
        return state;
      }
      if (state.timeLeftSeconds <= 1) {
        return revealCurrentQuestion({ ...state, timeLeftSeconds: 0 });
      }
      return { ...state, timeLeftSeconds: state.timeLeftSeconds - 1 };
    }

    case "REVEAL_ANSWER": {
      return revealCurrentQuestion(state);
    }

    case "ADVANCE_STEP": {
      const activeQuestions = getActiveQuestions(state.questions);
      if (state.phase === "REVEAL_ANSWER") {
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
        return {
          ...state,
          phase: "SCOREBOARD",
        };
      }

      if (state.phase === "SCOREBOARD") {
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
        };
      }

      return state;
    }

    default:
      return state;
  }
}

export function buildGameSessionSummary(
  state: MatchState,
  completedAt: Date = new Date(),
): GameSessionSummary {
  const activeQuestions = getActiveQuestions(state.questions);
  const recordsById = new Map(
    state.questionRecords.map((rec) => [rec.questionId, rec]),
  );

  const questionStats = activeQuestions.map((question) => {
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

  const sortedTeams = [...state.teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.correctCount - a.correctCount;
  });

  const teamRankings = sortedTeams.map((team, idx) => {
    const prev = idx > 0 ? sortedTeams[idx - 1] : undefined;
    const rank =
      prev && prev.score === team.score && prev.correctCount === team.correctCount
        ? undefined
        : idx + 1;
    return {
      rank: rank ?? 1,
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
    completedAt: completedAt.toISOString(),
    durationSeconds,
  });
}

export type ArenaKeyboardCommand =
  | { kind: "SELECT_OPTION"; optionId: OptionId }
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

  if (state.phase === "QUESTION_ACTIVE") {
    const optionId = KEY_TO_OPTION[key];
    if (optionId) {
      return { kind: "SELECT_OPTION", optionId };
    }
    if (key === " ") {
      const hasSelections = Object.keys(state.selections).length > 0;
      return hasSelections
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
    return { kind: "ADVANCE_STEP" };
  }

  return null;
}

export const ALLOWED_TIME_LIMITS: readonly TimeLimitSeconds[] = [
  15, 20, 30, 45, 60,
];

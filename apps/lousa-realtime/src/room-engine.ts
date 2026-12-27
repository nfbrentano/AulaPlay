import {
  GameSessionSummarySchema,
  RealtimeHostToServerMessageSchema,
  RealtimeRoomSettingsSchema,
  RealtimeStudentToServerMessageSchema,
  StudentQuestionPayloadSchema,
  generateSafeNickname,
  validateCustomNickname,
  type GameDeck,
  type GameQuestion,
  type GameSessionSummary,
  type OptionId,
  type RealtimeHostStateSync,
  type RealtimePlayerView,
  type RealtimeRoomPhase,
  type RealtimeRoomSettings,
  type RealtimeServerToHostMessage,
  type RealtimeServerToStudentMessage,
  type RealtimeTopEntry,
  type StudentQuestionPayload,
} from "@lousa-viva/contracts/schemas";

export const ROOM_INACTIVITY_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
export const ROOM_FINISHED_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_MAX_PLAYERS = 60;

export interface RoomTransport {
  send(connectionId: string, serializedMessage: string): void;
  close(connectionId: string, code?: number, reason?: string): void;
}

interface StoredPlayer {
  playerId: string;
  playerToken: string;
  connectionId: string | null;
  nickname: string;
  score: number;
  streak: number;
  correctCount: number;
  left?: boolean;
}

interface SubmittedAnswer {
  optionId: OptionId;
  answeredAtMs: number;
}

interface QuestionOutcome {
  questionId: string;
  prompt: string;
  correctOptionId: OptionId;
  explanation?: string;
  bnccCode?: string;
  totalAnswers: number;
  correctAnswers: number;
}

export interface RoomEngineOptions {
  pin: string;
  transport: RoomTransport;
  now?: () => number;
  inactivityTtlMs?: number;
  finishedTtlMs?: number;
}

export function buildStudentQuestionPayload(
  question: GameQuestion,
  questionNumber: number,
  totalQuestions: number,
  mirrorOptionText: boolean,
  startedAtMs: number,
  deadlineMs: number,
): StudentQuestionPayload {
  return StudentQuestionPayloadSchema.parse({
    id: question.id,
    questionNumber,
    totalQuestions,
    type: question.type,
    prompt: question.prompt,
    options: question.options.map((opt) => ({
      id: opt.id,
      text: mirrorOptionText ? opt.text : opt.id,
    })),
    timeLimitSeconds: question.timeLimitSeconds,
    mirrorOptionText,
    startedAtMs,
    deadlineMs,
  });
}

export class RoomEngine {
  private readonly pin: string;
  private readonly transport: RoomTransport;
  private readonly now: () => number;
  private readonly inactivityTtlMs: number;
  private readonly finishedTtlMs: number;

  private hostToken: string | null = null;
  private hostConnectionId: string | null = null;
  private sessionId: string | null = null;
  private gameDeck: GameDeck | null = null;
  private settings: RealtimeRoomSettings = RealtimeRoomSettingsSchema.parse({
    safeNicknamesOnly: true,
    mirrorOptionText: true,
    maxPlayers: DEFAULT_MAX_PLAYERS,
  });

  private phase: RealtimeRoomPhase = "LOBBY";
  private currentQuestionIndex = 0;
  private questionStartedAtMs = 0;
  private questionDeadlineMs = 0;
  private gameStartedAtMs = 0;

  private playersById = new Map<string, StoredPlayer>();
  private playerIdByToken = new Map<string, string>();
  private playerIdByConnection = new Map<string, string>();
  private currentAnswers = new Map<string, SubmittedAnswer>();
  private questionOutcomes: QuestionOutcome[] = [];
  private finalSummary: GameSessionSummary | undefined;

  private lastActivityMs: number;
  private finishedAtMs: number | null = null;
  private closed = false;

  constructor(options: RoomEngineOptions) {
    this.pin = options.pin;
    this.transport = options.transport;
    this.now = options.now ?? (() => Date.now());
    this.inactivityTtlMs = options.inactivityTtlMs ?? ROOM_INACTIVITY_TTL_MS;
    this.finishedTtlMs = options.finishedTtlMs ?? ROOM_FINISHED_TTL_MS;
    this.lastActivityMs = this.now();
  }

  getNextExpirationMs(): number {
    if (this.finishedAtMs !== null) {
      return this.finishedAtMs + this.finishedTtlMs;
    }
    return this.lastActivityMs + this.inactivityTtlMs;
  }

  isExpired(): boolean {
    if (this.closed) return true;
    return this.now() >= this.getNextExpirationMs();
  }

  isClosed(): boolean {
    return this.closed;
  }

  getPlayerCount(): number {
    return this.playersById.size;
  }

  purgeAndClose(reason = "Sala encerrada por expiração."): void {
    if (this.closed) return;
    const msg: RealtimeServerToStudentMessage = {
      type: "ROOM_CLOSED",
      reason,
    };
    const serialized = JSON.stringify(msg);
    for (const player of this.playersById.values()) {
      if (player.connectionId) {
        this.transport.send(player.connectionId, serialized);
        this.transport.close(player.connectionId, 1000, reason);
      }
    }
    if (this.hostConnectionId) {
      this.transport.close(this.hostConnectionId, 1000, reason);
    }

    this.playersById.clear();
    this.playerIdByToken.clear();
    this.playerIdByConnection.clear();
    this.currentAnswers.clear();
    this.questionOutcomes = [];
    this.finalSummary = undefined;
    this.gameDeck = null;
    this.hostConnectionId = null;
    this.closed = true;
  }

  handleDisconnect(connectionId: string): void {
    if (this.hostConnectionId === connectionId) {
      this.hostConnectionId = null;
      return;
    }
    const playerId = this.playerIdByConnection.get(connectionId);
    if (!playerId) return;
    this.playerIdByConnection.delete(connectionId);
    const player = this.playersById.get(playerId);
    if (player && player.connectionId === connectionId) {
      player.connectionId = null;
      this.sendHostSync();
    }
  }

  handleRawMessage(connectionId: string, rawText: string): void {
    if (this.isExpired()) {
      this.purgeAndClose();
      this.sendToConnection(connectionId, {
        type: "ROOM_CLOSED",
        reason: "Sala não encontrada ou encerrada.",
      });
      this.transport.close(connectionId, 1000, "Expired");
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      this.sendError(connectionId, "INVALID_JSON", "Mensagem inválida.");
      return;
    }

    const hostAttempt = RealtimeHostToServerMessageSchema.safeParse(parsedJson);
    if (hostAttempt.success) {
      this.handleHostMessage(connectionId, hostAttempt.data);
      return;
    }

    const studentAttempt =
      RealtimeStudentToServerMessageSchema.safeParse(parsedJson);
    if (studentAttempt.success) {
      this.handleStudentMessage(connectionId, studentAttempt.data);
      return;
    }

    this.sendError(
      connectionId,
      "INVALID_MESSAGE",
      "Formato de mensagem não suportado.",
    );
  }

  private handleHostMessage(
    connectionId: string,
    message: ReturnType<typeof RealtimeHostToServerMessageSchema.parse>,
  ): void {
    this.lastActivityMs = this.now();

    if (message.type === "HOST_INIT_ROOM") {
      if (this.hostToken && this.hostToken !== message.hostToken) {
        this.sendError(connectionId, "UNAUTHORIZED_HOST", "Token inválido.");
        return;
      }
      this.hostToken = message.hostToken;
      this.hostConnectionId = connectionId;
      this.sessionId = message.sessionId;
      this.gameDeck = message.gameDeck;
      if (message.settings) {
        this.settings = RealtimeRoomSettingsSchema.parse(message.settings);
      }
      this.sendHostSync();
      return;
    }

    if (!this.hostToken || message.hostToken !== this.hostToken) {
      this.sendError(connectionId, "UNAUTHORIZED_HOST", "Acesso negado.");
      return;
    }
    this.hostConnectionId = connectionId;

    switch (message.type) {
      case "HOST_UPDATE_SETTINGS": {
        this.settings = RealtimeRoomSettingsSchema.parse({
          ...this.settings,
          ...message.settings,
        });
        this.sendHostSync();
        break;
      }

      case "HOST_KICK_PLAYER": {
        const target = this.playersById.get(message.playerId);
        if (!target) return;
        this.playersById.delete(target.playerId);
        this.playerIdByToken.delete(target.playerToken);
        this.currentAnswers.delete(target.playerId);
        if (target.connectionId) {
          this.playerIdByConnection.delete(target.connectionId);
          this.sendToStudentConnection(target.connectionId, {
            type: "KICKED",
            reason: "Você foi removido desta sala pelo professor.",
          });
          this.transport.close(target.connectionId, 1000, "Kicked by host");
        }
        if (
          this.phase === "QUESTION_ACTIVE" &&
          this.haveAllActivePlayersAnswered()
        ) {
          this.revealCurrentQuestion();
          break;
        }
        this.sendHostSync();
        break;
      }

      case "HOST_START_GAME": {
        if (!this.gameDeck || this.gameDeck.questions.length === 0) {
          this.sendError(connectionId, "NO_DECK", "Sala sem questões carregadas.");
          return;
        }
        this.gameStartedAtMs = this.now();
        this.currentQuestionIndex = 0;
        this.questionOutcomes = [];
        this.finalSummary = undefined;
        this.finishedAtMs = null;
        for (const player of this.playersById.values()) {
          player.score = 0;
          player.streak = 0;
          player.correctCount = 0;
        }
        this.startCurrentQuestion();
        break;
      }

      case "HOST_REVEAL_ANSWER": {
        if (this.phase === "QUESTION_ACTIVE") {
          this.revealCurrentQuestion();
        }
        break;
      }

      case "HOST_NEXT_STEP": {
        if (!this.gameDeck) return;
        if (this.phase === "REVEAL_ANSWER") {
          const isLast =
            this.currentQuestionIndex >= this.gameDeck.questions.length - 1;
          if (isLast) {
            this.finishGame();
          } else {
            this.phase = "SCOREBOARD";
            const top5 = this.getTopRankings(5);
            const allSorted = this.getTopRankings(this.playersById.size);
            const rankById = new Map(allSorted.map((e) => [e.playerId, e.rank]));
            for (const player of this.playersById.values()) {
              if (player.connectionId) {
                this.sendToStudentConnection(player.connectionId, {
                  type: "SCOREBOARD_UPDATED",
                  rank: rankById.get(player.playerId) ?? 1,
                  totalScore: player.score,
                  top5,
                });
              }
            }
            this.sendHostSync();
          }
        } else if (this.phase === "SCOREBOARD") {
          this.currentQuestionIndex += 1;
          this.startCurrentQuestion();
        }
        break;
      }

      case "HOST_END_GAME": {
        if (this.phase !== "FINISHED") {
          this.finishGame();
        }
        break;
      }
    }
  }

  private handleStudentMessage(
    connectionId: string,
    message: ReturnType<typeof RealtimeStudentToServerMessageSchema.parse>,
  ): void {
    this.lastActivityMs = this.now();

    if (message.type === "STUDENT_JOIN") {
      if (!this.gameDeck) {
        this.sendToStudentConnection(connectionId, {
          type: "ROOM_CLOSED",
          reason: "Sala não encontrada ou encerrada.",
        });
        return;
      }

      if (message.playerToken && this.playerIdByToken.has(message.playerToken)) {
        const existingId = this.playerIdByToken.get(message.playerToken)!;
        const player = this.playersById.get(existingId);
        if (player) {
          if (player.connectionId && player.connectionId !== connectionId) {
            this.playerIdByConnection.delete(player.connectionId);
          }
          player.connectionId = connectionId;
          this.playerIdByConnection.set(connectionId, player.playerId);
          this.sendWelcome(player);
          this.sendHostSync();
          return;
        }
      }

      if (this.playersById.size >= this.settings.maxPlayers) {
        this.sendError(
          connectionId,
          "ROOM_FULL",
          "Esta sala atingiu o limite máximo de participantes.",
        );
        return;
      }

      const usedNicknames = new Set(
        [...this.playersById.values()].map((p) => p.nickname),
      );

      let chosenNickname: string;
      if (this.settings.safeNicknamesOnly) {
        chosenNickname = generateSafeNickname(usedNicknames);
      } else {
        const rawNick = message.nickname?.trim() ?? "";
        if (!rawNick) {
          chosenNickname = generateSafeNickname(usedNicknames);
        } else {
          const check = validateCustomNickname(rawNick);
          if (!check.ok) {
            this.sendError(connectionId, "INVALID_NICKNAME", check.reason);
            return;
          }
          chosenNickname = check.nickname;
        }
      }

      const playerId = `pl_${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
      const playerToken = globalThis.crypto.randomUUID();
      const player: StoredPlayer = {
        playerId,
        playerToken,
        connectionId,
        nickname: chosenNickname,
        score: 0,
        streak: 0,
        correctCount: 0,
      };

      this.playersById.set(playerId, player);
      this.playerIdByToken.set(playerToken, playerId);
      this.playerIdByConnection.set(connectionId, playerId);

      this.sendWelcome(player);
      this.sendHostSync();
      return;
    }

    if (message.type === "STUDENT_SUBMIT_ANSWER") {
      if (this.phase !== "QUESTION_ACTIVE" || !this.gameDeck) {
        return;
      }
      const playerId = this.playerIdByToken.get(message.playerToken);
      if (!playerId) {
        this.sendError(connectionId, "UNKNOWN_PLAYER", "Participante inválido.");
        return;
      }
      const player = this.playersById.get(playerId);
      if (!player || player.connectionId !== connectionId) {
        return;
      }

      const question = this.gameDeck.questions[this.currentQuestionIndex];
      if (!question || question.id !== message.questionId) {
        return;
      }
      if (!question.options.some((opt) => opt.id === message.optionId)) {
        return;
      }

      const currentMs = this.now();
      // Server-authoritative deadline and single-submission check (CA07, RNF03)
      if (currentMs > this.questionDeadlineMs) {
        return;
      }
      if (this.currentAnswers.has(playerId)) {
        return;
      }

      this.currentAnswers.set(playerId, {
        optionId: message.optionId,
        answeredAtMs: currentMs,
      });

      this.sendToStudentConnection(connectionId, {
        type: "ANSWER_ACCEPTED",
        questionId: question.id,
        optionId: message.optionId,
      });
      if (this.haveAllActivePlayersAnswered()) {
        this.revealCurrentQuestion();
        return;
      }
      this.sendHostSync();
      return;
    }

    if (message.type === "STUDENT_LEAVE") {
      const playerId = this.playerIdByToken.get(message.playerToken);
      if (!playerId) return;
      const player = this.playersById.get(playerId);
      if (!player) return;

      player.left = true;
      if (player.connectionId) {
        this.playerIdByConnection.delete(player.connectionId);
        this.transport.close(player.connectionId, 1000, "Student left");
        player.connectionId = null;
      }
      this.playerIdByToken.delete(player.playerToken);
      this.currentAnswers.delete(player.playerId);

      const remainingActive = [...this.playersById.values()].filter(
        (p) => !p.left,
      );
      if (
        this.phase !== "LOBBY" &&
        this.phase !== "FINISHED" &&
        remainingActive.length === 0
      ) {
        this.finishGame();
        return;
      }

      if (
        this.phase === "QUESTION_ACTIVE" &&
        this.haveAllActivePlayersAnswered()
      ) {
        this.revealCurrentQuestion();
        return;
      }

      this.sendHostSync();
    }
  }

  private startCurrentQuestion(): void {
    if (!this.gameDeck) return;
    const question = this.gameDeck.questions[this.currentQuestionIndex];
    if (!question) {
      this.finishGame();
      return;
    }

    this.phase = "QUESTION_ACTIVE";
    this.currentAnswers.clear();
    this.questionStartedAtMs = this.now();
    this.questionDeadlineMs =
      this.questionStartedAtMs + question.timeLimitSeconds * 1000;

    const studentPayload = buildStudentQuestionPayload(
      question,
      this.currentQuestionIndex + 1,
      this.gameDeck.questions.length,
      this.settings.mirrorOptionText,
      this.questionStartedAtMs,
      this.questionDeadlineMs,
    );

    const msg: RealtimeServerToStudentMessage = {
      type: "QUESTION_STARTED",
      question: studentPayload,
    };
    const serialized = JSON.stringify(msg);
    for (const player of this.playersById.values()) {
      if (player.left || !player.connectionId) continue;
      this.transport.send(player.connectionId, serialized);
    }
    this.sendHostSync();
  }

  private haveAllActivePlayersAnswered(): boolean {
    const activePlayers = [...this.playersById.values()].filter((p) => !p.left);
    if (activePlayers.length === 0) return false;
    return activePlayers.every((player) =>
      this.currentAnswers.has(player.playerId),
    );
  }

  private revealCurrentQuestion(): void {
    if (!this.gameDeck) return;
    const question = this.gameDeck.questions[this.currentQuestionIndex];
    if (!question) return;

    this.phase = "REVEAL_ANSWER";
    const totalDurationMs = Math.max(1, question.timeLimitSeconds * 1000);
    let totalAnswers = 0;
    let correctAnswers = 0;

    for (const player of this.playersById.values()) {
      const submission = this.currentAnswers.get(player.playerId);
      let isCorrect = false;
      let pointsEarned = 0;

      if (submission) {
        totalAnswers += 1;
        if (submission.optionId === question.correctOptionId) {
          isCorrect = true;
          correctAnswers += 1;
          player.streak += 1;
          player.correctCount += 1;
          const remainingMs = Math.max(
            0,
            this.questionDeadlineMs - submission.answeredAtMs,
          );
          const speedBonus = Math.round((remainingMs / totalDurationMs) * 300);
          const streakBonus = Math.min(player.streak - 1, 4) * 100;
          pointsEarned = question.points + speedBonus + streakBonus;
          player.score += pointsEarned;
        } else {
          player.streak = 0;
        }
      } else {
        player.streak = 0;
      }

      if (player.connectionId && !player.left) {
        this.sendToStudentConnection(player.connectionId, {
          type: "ANSWER_REVEALED",
          questionId: question.id,
          correctOptionId: question.correctOptionId,
          isCorrect,
          pointsEarned,
          totalScore: player.score,
          streak: player.streak,
          ...(question.explanation ? { explanation: question.explanation } : {}),
        });
      }
    }

    this.questionOutcomes.push({
      questionId: question.id,
      prompt: question.prompt,
      correctOptionId: question.correctOptionId,
      ...(question.explanation ? { explanation: question.explanation } : {}),
      ...(question.bnccCode ? { bnccCode: question.bnccCode } : {}),
      totalAnswers,
      correctAnswers,
    });

    this.sendHostSync();
  }

  private finishGame(): void {
    if (!this.gameDeck || !this.sessionId) return;
    this.phase = "FINISHED";
    this.finishedAtMs = this.now();

    const outcomesById = new Map(
      this.questionOutcomes.map((o) => [o.questionId, o]),
    );
    const questionStats = this.gameDeck.questions.map((question) => {
      const outcome = outcomesById.get(question.id);
      const totalAnswers = outcome?.totalAnswers ?? 0;
      const correctAnswers = outcome?.correctAnswers ?? 0;
      const accuracyPercent =
        totalAnswers > 0
          ? Math.round((correctAnswers / totalAnswers) * 100)
          : 0;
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
      (sum, q) => sum + q.totalAnswers,
      0,
    );
    const totalCorrectAll = questionStats.reduce(
      (sum, q) => sum + q.correctAnswers,
      0,
    );
    const overallAccuracy =
      totalAnswersAll > 0
        ? Math.round((totalCorrectAll / totalAnswersAll) * 100)
        : 0;

    // Strictly anonymized teamRankings (never expose student PII/nicknames to persistent summary)
    const sorted = this.getTopRankings(this.playersById.size);
    const anonymousTop3 = sorted.slice(0, 3).map((entry) => ({
      rank: entry.rank,
      teamName: `Participante #${entry.rank}`,
      score: entry.score,
      correctCount:
        this.playersById.get(entry.playerId)?.correctCount ?? 0,
    }));

    const durationSeconds = this.gameStartedAtMs
      ? Math.max(0, Math.round((this.now() - this.gameStartedAtMs) / 1000))
      : 0;

    this.finalSummary = GameSessionSummarySchema.parse({
      sessionId: this.sessionId,
      deckId: this.gameDeck.deckId,
      lessonId: this.gameDeck.lessonId,
      lessonTitle: this.gameDeck.title,
      ...(this.gameDeck.metadata.subject
        ? { subject: this.gameDeck.metadata.subject }
        : {}),
      ...(this.gameDeck.metadata.grade
        ? { grade: this.gameDeck.metadata.grade }
        : {}),
      bnccCodes: this.gameDeck.metadata.bnccCodes,
      mode: "qr_live",
      dynamic: "classic",
      totalParticipants: this.playersById.size,
      overallAccuracy,
      questionStats,
      ...(anonymousTop3.length > 0 ? { teamRankings: anonymousTop3 } : {}),
      completedAt: new Date(this.now()).toISOString(),
      durationSeconds,
    });

    const rankById = new Map(sorted.map((e) => [e.playerId, e.rank]));
    for (const player of this.playersById.values()) {
      if (player.connectionId && !player.left) {
        this.sendToStudentConnection(player.connectionId, {
          type: "GAME_FINISHED",
          rank: rankById.get(player.playerId) ?? 1,
          totalScore: player.score,
          totalPlayers: this.playersById.size,
        });
      }
    }

    this.sendHostSync();
  }

  private getTopRankings(limit: number): RealtimeTopEntry[] {
    const sorted = [...this.playersById.values()].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.correctCount - a.correctCount;
    });

    const result: RealtimeTopEntry[] = [];
    for (let i = 0; i < sorted.length && result.length < limit; i += 1) {
      const player = sorted[i]!;
      const prev = i > 0 ? sorted[i - 1]! : undefined;
      const rank =
        prev &&
        prev.score === player.score &&
        prev.correctCount === player.correctCount
          ? result[i - 1]!.rank
          : i + 1;

      result.push({
        rank,
        playerId: player.playerId,
        nickname: player.nickname,
        score: player.score,
        streak: player.streak,
      });
    }
    return result;
  }

  private sendWelcome(player: StoredPlayer): void {
    if (!player.connectionId || !this.gameDeck) return;
    const question =
      this.phase === "QUESTION_ACTIVE"
        ? this.gameDeck.questions[this.currentQuestionIndex]
        : undefined;

    const currentQuestion = question
      ? buildStudentQuestionPayload(
          question,
          this.currentQuestionIndex + 1,
          this.gameDeck.questions.length,
          this.settings.mirrorOptionText,
          this.questionStartedAtMs,
          this.questionDeadlineMs,
        )
      : undefined;

    const existingAnswer = this.currentAnswers.get(player.playerId);

    this.sendToStudentConnection(player.connectionId, {
      type: "STUDENT_WELCOME",
      pin: this.pin,
      playerId: player.playerId,
      playerToken: player.playerToken,
      nickname: player.nickname,
      score: player.score,
      streak: player.streak,
      phase: this.phase,
      safeNicknamesOnly: this.settings.safeNicknamesOnly,
      ...(existingAnswer ? { submittedOptionId: existingAnswer.optionId } : {}),
      ...(currentQuestion ? { currentQuestion } : {}),
    });
  }

  private sendHostSync(): void {
    if (!this.hostConnectionId) return;

    const players: RealtimePlayerView[] = [...this.playersById.values()]
      .filter((p) => !p.left)
      .map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        score: p.score,
        streak: p.streak,
        connected: p.connectionId !== null,
      }));

    const distribution: Record<OptionId, number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const ans of this.currentAnswers.values()) {
      distribution[ans.optionId] += 1;
    }

    const activeQ = this.gameDeck?.questions[this.currentQuestionIndex];
    const msg: RealtimeHostStateSync = {
      type: "HOST_STATE_SYNC",
      pin: this.pin,
      phase: this.phase,
      settings: this.settings,
      players,
      top5: this.getTopRankings(5),
      currentQuestionIndex: this.currentQuestionIndex,
      totalQuestions: this.gameDeck?.questions.length ?? 0,
      answeredCount: this.currentAnswers.size,
      connectedCount: players.filter((p) => p.connected).length,
      distribution,
      ...(activeQ
        ? {
            currentQuestion: {
              id: activeQ.id,
              prompt: activeQ.prompt,
              options: activeQ.options,
              correctOptionId: activeQ.correctOptionId,
              ...(activeQ.explanation
                ? { explanation: activeQ.explanation }
                : {}),
              ...(activeQ.bnccCode ? { bnccCode: activeQ.bnccCode } : {}),
              timeLimitSeconds: activeQ.timeLimitSeconds,
              deadlineMs: this.questionDeadlineMs,
            },
          }
        : {}),
      ...(this.finalSummary ? { summary: this.finalSummary } : {}),
    };

    this.sendToHostConnection(this.hostConnectionId, msg);
  }

  private sendToHostConnection(
    connectionId: string,
    payload: RealtimeServerToHostMessage,
  ): void {
    this.transport.send(connectionId, JSON.stringify(payload));
  }

  private sendToStudentConnection(
    connectionId: string,
    payload: RealtimeServerToStudentMessage,
  ): void {
    this.transport.send(connectionId, JSON.stringify(payload));
  }

  private sendToConnection(connectionId: string, payload: unknown): void {
    this.transport.send(connectionId, JSON.stringify(payload));
  }

  private sendError(connectionId: string, code: string, message: string): void {
    this.transport.send(
      connectionId,
      JSON.stringify({ type: "ERROR", code, message }),
    );
  }
}

import { z } from "zod";
import {
  ContentLanguageSchema,
  GameDeckSchema,
  GameQuestionOptionSchema,
  GameSessionSummarySchema,
  OptionIdSchema,
  TimeLimitSecondsSchema,
} from "./game.js";

export const RoomPinSchema = z.string().regex(/^\d{6}$/, "PIN must be 6 digits");

export const RealtimeRoomPhaseSchema = z.enum([
  "LOBBY",
  "QUESTION_ACTIVE",
  "REVEAL_ANSWER",
  "SCOREBOARD",
  "FINISHED",
]);
export type RealtimeRoomPhase = z.infer<typeof RealtimeRoomPhaseSchema>;

/**
 * Student-facing question payload strictly omits correctOptionId and explanation (RNF03 anti-cheat).
 */
export const StudentQuestionPayloadSchema = z.object({
  id: z.string().trim().min(1),
  questionNumber: z.number().int().min(1),
  totalQuestions: z.number().int().min(1),
  type: z.enum(["multiple_choice", "true_false"]),
  prompt: z.string().trim().min(1),
  options: z.array(GameQuestionOptionSchema).min(2).max(4),
  timeLimitSeconds: TimeLimitSecondsSchema,
  mirrorOptionText: z.boolean(),
  startedAtMs: z.number().int().nonnegative(),
  deadlineMs: z.number().int().nonnegative(),
});
export type StudentQuestionPayload = z.infer<typeof StudentQuestionPayloadSchema>;

export const RealtimePlayerViewSchema = z.object({
  playerId: z.string().trim().min(1),
  nickname: z.string().trim().min(1),
  score: z.number().int().min(0),
  streak: z.number().int().min(0),
  connected: z.boolean(),
});
export type RealtimePlayerView = z.infer<typeof RealtimePlayerViewSchema>;

export const RealtimeTopEntrySchema = z.object({
  rank: z.number().int().min(1),
  playerId: z.string().trim().min(1),
  nickname: z.string().trim().min(1),
  score: z.number().int().min(0),
  streak: z.number().int().min(0),
});
export type RealtimeTopEntry = z.infer<typeof RealtimeTopEntrySchema>;

export const RealtimeRoomSettingsSchema = z.object({
  safeNicknamesOnly: z.boolean().default(true),
  mirrorOptionText: z.boolean().default(true),
  maxPlayers: z.number().int().min(2).max(200).default(60),
});
export type RealtimeRoomSettings = z.infer<typeof RealtimeRoomSettingsSchema>;

export const RealtimeHostToServerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("HOST_INIT_ROOM"),
    hostToken: z.string().trim().min(1),
    sessionId: z.string().trim().min(1),
    gameDeck: GameDeckSchema,
    settings: RealtimeRoomSettingsSchema.optional(),
  }),
  z.object({
    type: z.literal("HOST_UPDATE_SETTINGS"),
    hostToken: z.string().trim().min(1),
    settings: RealtimeRoomSettingsSchema.partial(),
  }),
  z.object({
    type: z.literal("HOST_KICK_PLAYER"),
    hostToken: z.string().trim().min(1),
    playerId: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal("HOST_START_GAME"),
    hostToken: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal("HOST_REVEAL_ANSWER"),
    hostToken: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal("HOST_NEXT_STEP"),
    hostToken: z.string().trim().min(1),
  }),
  z.object({
    type: z.literal("HOST_END_GAME"),
    hostToken: z.string().trim().min(1),
  }),
]);
export type RealtimeHostToServerMessage = z.infer<
  typeof RealtimeHostToServerMessageSchema
>;

export const RealtimeStudentToServerMessageSchema = z.discriminatedUnion(
  "type",
  [
    z.object({
      type: z.literal("STUDENT_JOIN"),
      playerToken: z.string().trim().min(1).optional(),
      nickname: z.string().trim().min(1).max(32).optional(),
    }),
    z.object({
      type: z.literal("STUDENT_SUBMIT_ANSWER"),
      playerToken: z.string().trim().min(1),
      questionId: z.string().trim().min(1),
      optionId: OptionIdSchema,
    }),
    z.object({
      type: z.literal("STUDENT_LEAVE"),
      playerToken: z.string().trim().min(1),
    }),
  ],
);
export type RealtimeStudentToServerMessage = z.infer<
  typeof RealtimeStudentToServerMessageSchema
>;

export const OptionDistributionSchema = z.record(OptionIdSchema, z.number().int().min(0));

export const RealtimeHostStateSyncSchema = z.object({
  type: z.literal("HOST_STATE_SYNC"),
  pin: RoomPinSchema,
  phase: RealtimeRoomPhaseSchema,
  settings: RealtimeRoomSettingsSchema,
  players: z.array(RealtimePlayerViewSchema),
  top5: z.array(RealtimeTopEntrySchema),
  currentQuestionIndex: z.number().int().min(0),
  totalQuestions: z.number().int().min(0),
  answeredCount: z.number().int().min(0),
  connectedCount: z.number().int().min(0),
  distribution: OptionDistributionSchema,
  currentQuestion: z
    .object({
      id: z.string(),
      prompt: z.string(),
      options: z.array(GameQuestionOptionSchema).min(2).max(4).optional(),
      correctOptionId: OptionIdSchema,
      explanation: z.string().optional(),
      bnccCode: z.string().optional(),
      timeLimitSeconds: TimeLimitSecondsSchema,
      deadlineMs: z.number().int().nonnegative(),
    })
    .optional(),
  summary: GameSessionSummarySchema.optional(),
});
export type RealtimeHostStateSync = z.infer<typeof RealtimeHostStateSyncSchema>;

export const RealtimeServerToHostMessageSchema = z.discriminatedUnion("type", [
  RealtimeHostStateSyncSchema,
  z.object({
    type: z.literal("ERROR"),
    code: z.string(),
    message: z.string(),
  }),
]);
export type RealtimeServerToHostMessage = z.infer<
  typeof RealtimeServerToHostMessageSchema
>;

export const RealtimeServerToStudentMessageSchema = z.discriminatedUnion(
  "type",
  [
    z.object({
      type: z.literal("STUDENT_WELCOME"),
      pin: RoomPinSchema,
      playerId: z.string().trim().min(1),
      playerToken: z.string().trim().min(1),
      nickname: z.string().trim().min(1),
      score: z.number().int().min(0),
      streak: z.number().int().min(0),
      phase: RealtimeRoomPhaseSchema,
      safeNicknamesOnly: z.boolean(),
      submittedOptionId: OptionIdSchema.optional(),
      currentQuestion: StudentQuestionPayloadSchema.optional(),
    }),
    z.object({
      type: z.literal("QUESTION_STARTED"),
      question: StudentQuestionPayloadSchema,
    }),
    z.object({
      type: z.literal("ANSWER_ACCEPTED"),
      questionId: z.string().trim().min(1),
      optionId: OptionIdSchema,
    }),
    z.object({
      type: z.literal("ANSWER_REVEALED"),
      questionId: z.string().trim().min(1),
      correctOptionId: OptionIdSchema,
      isCorrect: z.boolean(),
      pointsEarned: z.number().int().min(0),
      totalScore: z.number().int().min(0),
      streak: z.number().int().min(0),
      explanation: z.string().optional(),
    }),
    z.object({
      type: z.literal("SCOREBOARD_UPDATED"),
      rank: z.number().int().min(1),
      totalScore: z.number().int().min(0),
      top5: z.array(RealtimeTopEntrySchema),
    }),
    z.object({
      type: z.literal("GAME_FINISHED"),
      rank: z.number().int().min(1),
      totalScore: z.number().int().min(0),
      totalPlayers: z.number().int().min(0),
    }),
    z.object({
      type: z.literal("KICKED"),
      reason: z.string(),
    }),
    z.object({
      type: z.literal("ROOM_CLOSED"),
      reason: z.string(),
    }),
    z.object({
      type: z.literal("ERROR"),
      code: z.string(),
      message: z.string(),
    }),
  ],
);
export type RealtimeServerToStudentMessage = z.infer<
  typeof RealtimeServerToStudentMessageSchema
>;

export const LiveRoomPacingModeSchema = z.enum(["live_sync", "self_paced"]);
export type LiveRoomPacingMode = z.infer<typeof LiveRoomPacingModeSchema>;

export const LiveRoomPublicQuestionSchema = z.object({
  id: z.string().trim().min(1),
  questionNumber: z.number().int().min(1),
  totalQuestions: z.number().int().min(1),
  language: ContentLanguageSchema.optional(),
  optionsLanguage: ContentLanguageSchema.optional(),
  gameTitle: z.string().trim().min(1).optional(),
  type: z.enum(["multiple_choice", "true_false"]),
  prompt: z.string().trim().min(1),
  imageUrl: z.string().trim().min(1).optional(),
  imageAlt: z.string().trim().max(240).optional(),
  options: z.array(GameQuestionOptionSchema).min(2).max(4),
  timeLimitSeconds: TimeLimitSecondsSchema,
  points: z.number().int().positive().default(1000),
  startedAtMs: z.number().int().nonnegative().optional(),
  deadlineMs: z.number().int().nonnegative().optional(),
  pausedRemainingMs: z.number().int().nonnegative().optional(),
  correctOptionId: OptionIdSchema.optional(),
  explanation: z.string().optional(),
});
export type LiveRoomPublicQuestion = z.infer<
  typeof LiveRoomPublicQuestionSchema
>;

export const LiveRoomPlayerFeedbackSchema = z.object({
  questionId: z.string().trim().min(1),
  isCorrect: z.boolean(),
  pointsEarned: z.number().int().min(0),
  correctOptionId: OptionIdSchema,
  explanation: z.string().optional(),
});
export type LiveRoomPlayerFeedback = z.infer<
  typeof LiveRoomPlayerFeedbackSchema
>;

export const CryptoHackEndConditionSchema = z.enum(["time", "target_crypto"]);
export type CryptoHackEndCondition = z.infer<
  typeof CryptoHackEndConditionSchema
>;

export const CryptoHackConfigSchema = z.object({
  endCondition: CryptoHackEndConditionSchema,
  durationSeconds: z.number().int().min(60).max(1800).default(300),
  targetCrypto: z.number().int().min(100).max(100000).default(1000),
  hacksEnabled: z.boolean().default(true),
  endsAtMs: z.number().int().nonnegative().optional(),
  pausedRemainingMs: z.number().int().nonnegative().optional(),
});
export type CryptoHackConfig = z.infer<typeof CryptoHackConfigSchema>;

export const CryptoHackTerminalRewardTypeSchema = z.enum([
  "flat_25",
  "plus_50_pct",
  "double",
  "shield",
  "mini_bonus",
  "hack",
]);
export type CryptoHackTerminalRewardType = z.infer<
  typeof CryptoHackTerminalRewardTypeSchema
>;

export const CryptoHackEventTypeSchema = z.enum([
  "hack_success",
  "hack_blocked",
  "hack_failed",
  "terminal_win",
  "shield_gained",
  "game_finished",
]);
export type CryptoHackEventType = z.infer<typeof CryptoHackEventTypeSchema>;

export const CryptoHackEventSchema = z.object({
  eventId: z.string().trim().min(1).max(80),
  type: CryptoHackEventTypeSchema,
  actorId: z.string().trim().min(1).max(64),
  actorNickname: z.string().trim().min(1).max(40),
  targetId: z.string().trim().min(1).max(64).nullable().optional(),
  targetNickname: z.string().trim().min(1).max(40).nullable().optional(),
  amount: z.number().int().min(0).default(0),
  blocked: z.boolean().default(false),
  message: z.string().trim().min(1).max(240),
  createdAtMs: z.number().int().nonnegative(),
});
export type CryptoHackEvent = z.infer<typeof CryptoHackEventSchema>;

export const CryptoHackPlayerFeedbackSchema = z.object({
  requestId: z.string().trim().min(1),
  kind: z.enum(["terminal_reward", "hack_attempt", "hack_victim"]),
  outcome: z.enum([
    "credited",
    "shield_activated",
    "hack_success",
    "hack_blocked",
    "hack_wrong_password",
    "stolen",
    "shield_defended",
  ]),
  deltaCrypto: z.number().int(),
  peerNickname: z.string().trim().min(1).max(40).nullable().optional(),
  updatedAtMs: z.number().int().nonnegative(),
});
export type CryptoHackPlayerFeedback = z.infer<
  typeof CryptoHackPlayerFeedbackSchema
>;

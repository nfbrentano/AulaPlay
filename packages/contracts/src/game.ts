import { ZodError, z } from "zod";
import { CallbackWebhookSchema, CanonicalLessonSourceSchema } from "./lesson.js";

export const OptionIdSchema = z.enum(["A", "B", "C", "D"]);
export type OptionId = z.infer<typeof OptionIdSchema>;

export const GameQuestionOptionSchema = z.object({
  id: OptionIdSchema,
  text: z.string().trim().min(1),
});

export type GameQuestionOption = z.infer<typeof GameQuestionOptionSchema>;

export const TimeLimitSecondsSchema = z.union([
  z.literal(15),
  z.literal(20),
  z.literal(30),
  z.literal(45),
  z.literal(60),
]);

export type TimeLimitSeconds = z.infer<typeof TimeLimitSecondsSchema>;

export const GameQuestionSchema = z
  .object({
    id: z.string().trim().min(1),
    sourceSlideIndex: z.number().int().min(1).optional(),
    type: z.enum(["multiple_choice", "true_false"]),
    prompt: z.string().trim().min(1),
    imageUrl: z.string().trim().min(1).optional(),
    imageAlt: z.string().trim().max(240).optional(),
    options: z.array(GameQuestionOptionSchema).min(2).max(4),
    correctOptionId: OptionIdSchema,
    targetAnswer: z.string().trim().min(1).optional(),
    targetSentence: z.string().trim().min(1).optional(),
    explanation: z.string().optional(),
    bnccCode: z.string().trim().min(1).optional(),
    timeLimitSeconds: TimeLimitSecondsSchema.default(30),
    points: z.number().int().positive().default(1000),
    confidence: z.enum(["high", "needs_review"]),
  })
  .superRefine((question, ctx) => {
    const seenIds = new Set<OptionId>();
    for (const option of question.options) {
      if (seenIds.has(option.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: `Duplicate option id: ${option.id}`,
        });
      }
      seenIds.add(option.id);
    }

    if (!seenIds.has(question.correctOptionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctOptionId"],
        message: "correctOptionId must match one of the provided options",
      });
    }

    if (question.type === "true_false" && question.options.length !== 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "true_false questions must have exactly 2 options",
      });
    }
  });

export type GameQuestion = z.infer<typeof GameQuestionSchema>;

/** Language of the deck content, which decides the read-aloud voice. */
export const ContentLanguageSchema = z.enum(["pt", "en", "es", "fr"]);
export type ContentLanguage = z.infer<typeof ContentLanguageSchema>;

export const GameDeckMetadataSchema = z.object({
  language: ContentLanguageSchema.optional(),
  /** Set only when the answers are in another language than the questions. */
  optionsLanguage: ContentLanguageSchema.optional(),
  subject: z.string().optional(),
  grade: z.string().optional(),
  bnccCodes: z.array(z.string().trim().min(1)),
  extractionMode: z.enum(["deterministic", "ai_assisted", "ai_generated"]),
});

export type GameDeckMetadata = z.infer<typeof GameDeckMetadataSchema>;

/** Credit for a deck copied from a school library. `name: null` = removed account. */
export const OriginalAuthorSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(120).nullable(),
});

export type OriginalAuthor = z.infer<typeof OriginalAuthorSchema>;

export const GameDeckSchema = z.object({
  deckId: z.string().trim().min(1),
  lessonId: z.string().trim().min(1),
  contentHash: z.string().trim().min(1),
  title: z.string().trim().min(1),
  metadata: GameDeckMetadataSchema,
  questions: z.array(GameQuestionSchema).min(1),
  createdAt: z.string().datetime(),
  originalAuthor: OriginalAuthorSchema.optional(),
});

export type GameDeck = z.infer<typeof GameDeckSchema>;

export const GameSessionSchema = z.object({
  sessionId: z.string().trim().min(1),
  hostSecretHash: z.string().trim().min(1),
  gameDeck: GameDeckSchema,
  source: CanonicalLessonSourceSchema,
  returnUrl: z.string().trim().min(1).optional(),
  callbackWebhook: CallbackWebhookSchema.optional(),
  createdAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});

export type GameSession = z.infer<typeof GameSessionSchema>;

export const PublicGameSessionSchema = GameSessionSchema.omit({
  hostSecretHash: true,
  callbackWebhook: true,
});

export type PublicGameSession = z.infer<typeof PublicGameSessionSchema>;

export function toPublicGameSession(session: GameSession): PublicGameSession {
  const {
    hostSecretHash: _ignoredHash,
    callbackWebhook: _ignoredWebhook,
    ...publicFields
  } = session;
  void _ignoredHash;
  void _ignoredWebhook;
  return publicFields;
}

export const GameQuestionOptionCountsSchema = z.object({
  A: z.number().int().min(0).optional(),
  B: z.number().int().min(0).optional(),
  C: z.number().int().min(0).optional(),
  D: z.number().int().min(0).optional(),
});

export type GameQuestionOptionCounts = z.infer<
  typeof GameQuestionOptionCountsSchema
>;

export const GameSessionQuestionStatSchema = z.object({
  questionId: z.string().trim().min(1),
  prompt: z.string().trim().min(1),
  correctOptionId: OptionIdSchema,
  explanation: z.string().optional(),
  bnccCode: z.string().trim().min(1).optional(),
  totalAnswers: z.number().int().min(0),
  correctAnswers: z.number().int().min(0),
  accuracyPercent: z.number().min(0).max(100),
  optionCounts: GameQuestionOptionCountsSchema.optional(),
});

export type GameSessionQuestionStat = z.infer<typeof GameSessionQuestionStatSchema>;

export const GameSessionTeamRankingSchema = z.object({
  rank: z.number().int().min(1),
  /** Set in QR Code team rooms. */
  teamId: z.string().trim().min(1).optional(),
  teamName: z.string().trim().min(1),
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
});

export type GameSessionTeamRanking = z.infer<typeof GameSessionTeamRankingSchema>;

export const GameSessionPlayerRankingSchema = z.object({
  rank: z.number().int().min(1),
  playerId: z.string().trim().min(1),
  nickname: z.string().trim().min(1),
  score: z.number().int().min(0),
  correctCount: z.number().int().min(0),
  answeredCount: z.number().int().min(0),
  avgResponseMs: z.number().int().min(0).optional(),
  /** Set in QR Code team rooms. */
  teamId: z.string().trim().min(1).optional(),
  /** Public decoy vault password options embedded in Crypto Hack public rankings. */
  passwordOptions: z.array(z.string().trim().min(1).max(64)).max(4).optional(),
});

export type GameSessionPlayerRanking = z.infer<
  typeof GameSessionPlayerRankingSchema
>;

export const GameDynamicSchema = z.enum([
  "team_battle",
  "classic",
  "collective_challenge",
  "tug_of_war",
  "memory_game",
  "gameshow_quiz",
  "open_the_box",
  "anagram",
  "speed_quiz",
  "speaking_cards",
  "unjumble",
  "flash_cards",
  "spin_the_wheel",
  "crypto_hack",
]);

export type GameDynamic = z.infer<typeof GameDynamicSchema>;

export const GameSessionTugOfWarSummarySchema = z.object({
  position: z.number().int(),
  targetPulls: z.number().int().min(1),
});

export type GameSessionTugOfWarSummary = z.infer<
  typeof GameSessionTugOfWarSummarySchema
>;

export const GameSessionGameshowSummarySchema = z.object({
  bonusPointsAwarded: z.number().int().min(0),
  bonusRoundsCompleted: z.number().int().min(0),
});

export type GameSessionGameshowSummary = z.infer<
  typeof GameSessionGameshowSummarySchema
>;

export const GameSessionSummarySchema = z.object({
  sessionId: z.string().trim().min(1),
  deckId: z.string().trim().min(1),
  lessonId: z.string().trim().min(1),
  lessonTitle: z.string().trim().min(1),
  subject: z.string().optional(),
  language: ContentLanguageSchema.optional(),
  optionsLanguage: ContentLanguageSchema.optional(),
  grade: z.string().optional(),
  bnccCodes: z.array(z.string().trim().min(1)),
  mode: z.enum(["teams_board", "qr_live"]),
  dynamic: GameDynamicSchema,
  totalParticipants: z.number().int().min(0),
  overallAccuracy: z.number().min(0).max(100),
  questionStats: z.array(GameSessionQuestionStatSchema).min(1),
  teamRankings: z.array(GameSessionTeamRankingSchema).optional(),
  playerRankings: z.array(GameSessionPlayerRankingSchema).optional(),
  tugOfWar: GameSessionTugOfWarSummarySchema.optional(),
  gameshow: GameSessionGameshowSummarySchema.optional(),
  completedAt: z.string().datetime(),
  durationSeconds: z.number().int().min(0),
});

export type GameSessionSummary = z.infer<typeof GameSessionSummarySchema>;

export interface FormattedValidationIssue {
  path: string;
  message: string;
}

export function formatZodErrors(error: ZodError): FormattedValidationIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join(".") : "root",
    message: issue.message,
  }));
}

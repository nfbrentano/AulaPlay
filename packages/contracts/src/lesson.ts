import { z } from "zod";

export const CanonicalLessonSourceSchema = z.enum([
  "stacy_api",
  "stacy_postmessage",
  "bookmarklet",
  "manual_import",
  "demo",
]);

export type CanonicalLessonSource = z.infer<typeof CanonicalLessonSourceSchema>;

export const SlideKindSchema = z.enum([
  "cover",
  "content",
  "quiz",
  "answer_key",
  "activity",
  "unknown",
]);

export type SlideKind = z.infer<typeof SlideKindSchema>;

export const StructuredQuizSchema = z
  .object({
    question: z.string().trim().min(1),
    options: z.array(z.string().trim().min(1)).min(2).max(4),
    correctIndex: z.number().int().min(0).max(3).optional(),
    explanation: z.string().optional(),
  })
  .superRefine((quiz, ctx) => {
    if (
      quiz.correctIndex !== undefined &&
      quiz.correctIndex >= quiz.options.length
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["correctIndex"],
        message: "correctIndex must reference an existing option index",
      });
    }
  });

export type StructuredQuiz = z.infer<typeof StructuredQuizSchema>;

export const CanonicalSlideSchema = z.object({
  index: z.number().int().min(1),
  id: z.string().trim().min(1).optional(),
  kind: SlideKindSchema.optional(),
  title: z.string().optional(),
  bodyText: z.string().optional(),
  bulletPoints: z.array(z.string()).optional(),
  imageUrl: z.string().trim().min(1).optional(),
  imageAlt: z.string().optional(),
  structuredQuiz: StructuredQuizSchema.optional(),
});

export type CanonicalSlide = z.infer<typeof CanonicalSlideSchema>;

export const CallbackWebhookSchema = z.object({
  url: z.string().url(),
  token: z.string().trim().min(1),
});

export type CallbackWebhook = z.infer<typeof CallbackWebhookSchema>;

export const CanonicalLessonMetadataSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  subject: z.string().optional(),
  grade: z.string().optional(),
  bnccCodes: z.array(z.string().trim().min(1)).optional(),
  language: z.literal("pt-BR").optional(),
  authorName: z.string().optional(),
});

export type CanonicalLessonMetadata = z.infer<typeof CanonicalLessonMetadataSchema>;

export const CanonicalLessonPayloadSchema = z.object({
  schemaVersion: z.literal("1.0"),
  source: CanonicalLessonSourceSchema,
  lesson: CanonicalLessonMetadataSchema,
  slides: z.array(CanonicalSlideSchema).min(1),
  returnUrl: z.string().trim().min(1).optional(),
  callbackWebhook: CallbackWebhookSchema.optional(),
});

export type CanonicalLessonPayload = z.infer<typeof CanonicalLessonPayloadSchema>;

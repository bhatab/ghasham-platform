import { z } from "zod";

const entityId = z.string().trim().min(1).max(191).regex(/^[A-Za-z0-9_-]+$/);
const contentGroupId = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const subjectKey = z.enum(["math", "physics", "chemistry", "biology"]);
const revealMode = z.enum(["immediate", "after_completion"]);

const entityIdArray = (max: number) => z.array(entityId).max(max).transform((items) => Array.from(new Set(items)));

export const createTrainingTestSchema = z.object({
  generationMode: z.enum(["custom", "review_boxes"]).optional().default("custom"),
  deliveryMode: z.enum(["electronic", "paper"]).optional().default("electronic"),
  contentGroupId: contentGroupId.optional(),
  subjectKeys: z.array(subjectKey).max(4).optional().default([]).transform((items) => Array.from(new Set(items))),
  lessonIds: entityIdArray(5000).optional().default([]),
  excludeTestIds: entityIdArray(50).optional().default([]),
  reviewBoxIds: entityIdArray(100).optional().default([]),
  questionCount: z.coerce.number().finite().int().positive().optional(),
  shuffleQuestions: z.boolean().optional().default(false),
  shuffleChoices: z.boolean().optional().default(false),
  revealMode: revealMode.optional().default("after_completion"),
  durationMinutes: z.coerce.number().finite().nonnegative().max(600).optional(),
  title: z.string().trim().max(180).optional(),
});


export const createMockTestSchema = z.object({
  deliveryMode: z.enum(["electronic", "paper"]).optional().default("paper"),
  excludeTestIds: entityIdArray(50).optional().default([]),
  shuffleChoices: z.boolean().optional().default(false),
  title: z.string().trim().max(180).optional(),
});

export const mockSectionSubmitSchema = z.object({
  sectionIndex: z.coerce.number().int().min(0).max(4),
});

export const quickTrainingTestSchema = z.object({
  mode: z.enum(["count", "subject", "errors", "repeated_mistakes", "lesson"]).optional().default("count"),
  count: z.coerce.number().finite().int().min(1).max(500).optional().default(20),
  subject: subjectKey.optional(),
  lessonId: entityId.optional(),
  range: z.enum(["today", "yesterday", "3days", "7days"]).optional().default("7days"),
  days: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60)]).optional().default(14),
  revealMode: revealMode.optional().default("after_completion"),
});

export const trainingAvailabilitySchema = z.object({
  lessonIds: entityIdArray(5000).optional().default([]),
  excludeTestIds: entityIdArray(50).optional().default([]),
});

const answerRequestSchema = z.object({
  req_id: z.unknown().optional(),
  question_id: z.unknown().optional(),
  selected_display_index: z.unknown().optional(),
  client_answered_at: z.unknown().optional(),
  response_time_ms: z.unknown().optional(),
});

export const answerBatchSchema = z.object({
  requests: z.array(answerRequestSchema).min(1).max(100),
  current_position: z.unknown().optional(),
});

export const trainingStateSchema = z.object({
  current_position: z.coerce.number().int().nonnegative().optional(),
  title: z.string().trim().min(1).max(180).optional(),
  question_id: entityId.optional(),
  flagged: z.boolean().optional(),
}).refine(
  (value) => (value.question_id === undefined) === (value.flagged === undefined),
  { message: "question_id and flagged must be provided together" },
);

export const renameTrainingTestSchema = z.object({
  title: z.string().trim().min(1).max(180),
});

export const createReviewBoxSchema = z.object({
  name: z.string().trim().min(1).max(120),
  questionId: entityId.optional(),
});

export const reviewBoxQuestionSchema = z.object({
  questionId: entityId,
});

export const paperGradeSchema = z.object({
  method: z.enum(["omr", "manual_key"]),
  wrongPositions: z.array(z.coerce.number().int().nonnegative()).max(500).optional().default([]),
  answers: z.array(z.object({
    position: z.coerce.number().int().nonnegative(),
    displayIndex: z.union([z.coerce.number().int().min(0).max(3), z.null()]),
  })).max(500).optional().default([]),
  reviewCount: z.coerce.number().finite().int().nonnegative().optional().default(0),
});

export type CreateTrainingTestInput = z.infer<typeof createTrainingTestSchema>;
export type CreateMockTestInput = z.infer<typeof createMockTestSchema>;
export type MockSectionSubmitInput = z.infer<typeof mockSectionSubmitSchema>;
export type QuickTrainingTestInput = z.infer<typeof quickTrainingTestSchema>;

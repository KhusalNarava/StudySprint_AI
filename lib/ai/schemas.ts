// Zod schemas and types for /api/coach. Source: docs/TRD.md section 9.1, docs/CONFLICT_LOG.md D3.
// Pure. Safe to import from both the server route and the browser.

import { z } from "zod";
import { MIN_DATE_KEY, isValidDateKey } from "../date";

export const COACH_MODES = ["plan", "rebalance", "coach"] as const;
export type CoachMode = (typeof COACH_MODES)[number];

export const COACH_MAX_BODY_BYTES = 16 * 1024;
export const COACH_MAX_QUESTION_LENGTH = 500;

const STUDY_METHODS = ["rebuild", "guided_practice", "focused_drill", "timed_recall"] as const;

// A real calendar date between 2020-01-01 and 2100-12-31, so date arithmetic can never overflow.
const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((key) => isValidDateKey(key) && key >= MIN_DATE_KEY && key <= "2100-12-31", "invalid date");
const shortText = (max: number) => z.string().max(max);

// Text the model writes. No web links of any kind (only search queries are allowed) and no control characters.
const URL_LIKE = /https?:\/\/|www\.|youtu\.be|youtube\.com/i;
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/;
const modelText = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((text) => !URL_LIKE.test(text), "no links")
    .refine((text) => !CONTROL_CHARS.test(text), "no control characters");

// ---- Request ----------------------------------------------------------------

// Mirrors `ContextDigest` in lib/types.ts, with hard caps. Unknown fields are refused.
export const contextDigestSchema = z.strictObject({
  generatedAt: z.number().finite(),
  today: dateKey,
  weeklyGoalMinutes: z.number().finite().min(0).max(100_000),
  weeklyLoggedMinutes: z.number().finite().min(0).max(100_000),
  remainingGoalMinutes: z.number().finite().min(0).max(100_000),
  subjectBreakdown: z
    .array(
      z.strictObject({
        subject: shortText(300),
        minutes: z.number().finite().min(0).max(100_000),
        averageConfidence: z.number().finite().min(0).max(5),
        lastStudiedDate: dateKey,
        daysInactive: z.number().finite().min(0).max(100_000),
        topics: z
          .array(z.strictObject({ topic: shortText(300), effectiveConfidence: z.number().finite().min(0).max(5) }))
          .max(5),
      }),
    )
    .max(12),
  weakestSubject: z
    .strictObject({ subject: shortText(300), averageConfidence: z.number().finite().min(0).max(5) })
    .optional(),
  examProfile: z
    .strictObject({
      examName: shortText(300),
      examDate: dateKey.nullable(),
      daysRemaining: z.number().finite().nullable(),
      targetOutcome: shortText(300),
      intensity: z.enum(["steady", "moderate", "intensive"]),
      dailyAvailableMinutes: z.number().finite().min(0).max(1440),
    })
    .optional(),
  activeWeaknesses: z
    .array(z.strictObject({ subject: shortText(300), topic: shortText(300), note: shortText(300) }))
    .max(10),
  currentPlanSummary: shortText(600).optional(),
  studyToday: z
    .strictObject({
      subjectsStudied: z.number().finite().min(0),
      dailyGoal: z.number().finite().min(0),
      goalMet: z.boolean(),
      currentStreak: z.number().finite().min(0),
    })
    .optional(),
  syllabus: z
    .array(
      z.strictObject({
        subject: shortText(300),
        completedChapters: z.number().finite().min(0),
        remainingChapters: z.number().finite().min(0),
        syllabusPercent: z.number().finite().min(0).max(100),
      }),
    )
    .max(12)
    .optional(),
});

export const coachRequestSchema = z.strictObject({
  mode: z.enum(COACH_MODES),
  digest: contextDigestSchema,
  question: z.string().trim().max(COACH_MAX_QUESTION_LENGTH).optional(),
});

// ---- Response ---------------------------------------------------------------

export const planItemSchema = z.strictObject({
  subject: modelText(60),
  topic: modelText(100, 0),
  minutes: z.number().int().min(5).max(240),
  method: z.enum(STUDY_METHODS),
  reason: modelText(200),
  // A search query only. The browser builds the YouTube search link.
  youtubeSearchQuery: modelText(100).optional(),
});

export const planDaySchema = z.strictObject({
  date: dateKey,
  items: z.array(planItemSchema).max(8),
});

const planBody = {
  summary: modelText(300),
  days: z.array(planDaySchema).max(14),
  warnings: z.array(modelText(200)).max(3),
};

export const planResultSchema = z.strictObject({ mode: z.literal("plan"), ...planBody });
export const rebalanceResultSchema = z.strictObject({ mode: z.literal("rebalance"), ...planBody });
export const coachAnswerSchema = z.strictObject({
  mode: z.literal("coach"),
  answer: modelText(600),
  nextActions: z.array(modelText(160)).max(3),
});

export const coachResultSchema = z.discriminatedUnion("mode", [
  planResultSchema,
  rebalanceResultSchema,
  coachAnswerSchema,
]);

export type CoachRequest = z.infer<typeof coachRequestSchema>;
export type PlanItemResult = z.infer<typeof planItemSchema>;
export type PlanDayResult = z.infer<typeof planDaySchema>;
export type PlanResult = z.infer<typeof planResultSchema>;
export type RebalanceResult = z.infer<typeof rebalanceResultSchema>;
export type CoachAnswer = z.infer<typeof coachAnswerSchema>;
export type CoachResult = PlanResult | RebalanceResult | CoachAnswer;

// What the route returns on success and what `requestCoach` always resolves with.
// `source: "ai"` is a validated model answer. `source: "local"` is the deterministic fallback.
export type CoachSuccess = CoachResult & { ok: true; source: "ai" | "local" };

export interface CoachErrorBody {
  ok: false;
  error: { code: string; message: string; retryable: boolean };
}

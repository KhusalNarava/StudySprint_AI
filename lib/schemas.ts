// Validation schemas (zod 4). Source: docs/TRD.md 4 and SPEC.md section 7.
// Form input is validated with specific, human, field-level messages.
// Stored data is validated when read back; it is never trusted.

import { z } from "zod";
import { MIN_DATE_KEY, addLocalDays, isFutureDate, isSupportedDate, isValidDateKey } from "./date";
import type { Confidence, StudySprintState } from "./types";

// ---------------------------------------------------------------- limits

export const MAX_SUBJECT_LENGTH = 60;
export const MAX_TOPIC_LENGTH = 100;
export const MIN_SESSION_MINUTES = 1;
export const MAX_SESSION_MINUTES = 1440;
export const MAX_WEEKLY_GOAL_MINUTES = 10_080; // 168 hours
export const MAX_HOURS_PER_WEEK = 168;
export const MAX_EXAM_NAME_LENGTH = 100;
export const MAX_TARGET_OUTCOME_LENGTH = 100;
export const MAX_NOTE_LENGTH = 500;
export const MAX_WEAKNESS_NOTES = 50;
export const MAX_PLAN_HISTORY = 10;
// Most sessions kept in one browser (CONFLICT_LOG D6). Far above real use; keeps History and storage fast.
export const MAX_STORED_SESSIONS = 5000;
export const MAX_PLAN_ITEMS = 100;
export const MAX_CHAPTER_TITLE_LENGTH = 100;
export const MAX_CHAPTERS_PER_SUBJECT = 100;
export const MAX_SYLLABUS_SUBJECTS = 200;
export const MIN_FOCUS_PRESET_MINUTES = 1;
export const MAX_FOCUS_PRESET_MINUTES = 240;
export const MIN_ANALYTICS_WINDOW_DAYS = 1;
export const MAX_ANALYTICS_WINDOW_DAYS = 365;
const MAX_ID_LENGTH = 100;
const MAX_TEXT_LENGTH = 500;

// ---------------------------------------------------------------- subject text

// Control characters (not tab, line breaks or other spacing) and bidi override or isolate marks.
// They can reverse or hide text in a table, so they are never kept in subject or topic text.
const UNSAFE_TEXT = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

export function stripUnsafeText(text: string): string {
  return text.replace(UNSAFE_TEXT, "");
}

// Remove unsafe characters, trim, and collapse inner whitespace runs to one space.
export function normalizeSubjectText(subject: string): string {
  return stripUnsafeText(subject).trim().replace(/\s+/g, " ");
}

// Grouping key: trimmed, inner whitespace collapsed, lower-cased.
export function makeSubjectKey(subject: string): string {
  return normalizeSubjectText(subject).toLowerCase();
}

// ---------------------------------------------------------------- result type

export type FieldErrors = Record<string, string>;
export type ValidationResult<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

// Keeps the first message per top-level field. Object.create(null) so a field
// named "__proto__" cannot affect the record.
function collectErrors(issues: ReadonlyArray<z.core.$ZodIssue>): FieldErrors {
  const errors: FieldErrors = Object.create(null) as FieldErrors;
  for (const issue of issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    if (!(key in errors)) errors[key] = issue.message;
  }
  return { ...errors };
}

function parseWithFieldErrors<T>(schema: z.ZodType<T>, input: unknown): ValidationResult<T> {
  const result = schema.safeParse(input);
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: collectErrors(result.error.issues) };
}

// ---------------------------------------------------------------- primitives

const INTEGER_TEXT = /^[+-]?\d+$/;
const DECIMAL_TEXT = /^[+-]?(\d+\.\d*|\.\d+)$/;

type NumberReading =
  | { kind: "missing" }
  | { kind: "invalid" }
  | { kind: "fraction" }
  | { kind: "integer"; value: number };

// Reads a number from a number or a numeric string typed in a form.
function readWholeNumber(input: unknown): NumberReading {
  if (input === undefined || input === null) return { kind: "missing" };
  let value: number;
  if (typeof input === "number") {
    value = input;
  } else if (typeof input === "string") {
    const text = input.trim();
    if (text === "") return { kind: "missing" };
    if (DECIMAL_TEXT.test(text)) return { kind: "fraction" };
    if (!INTEGER_TEXT.test(text)) return { kind: "invalid" };
    value = Number(text);
  } else {
    return { kind: "invalid" };
  }
  if (!Number.isFinite(value)) return { kind: "invalid" };
  if (!Number.isInteger(value)) return { kind: "fraction" };
  if (!Number.isSafeInteger(value)) return { kind: "invalid" };
  return { kind: "integer", value };
}

function wholeNumberField(
  messages: { missing: string; invalid: string; fraction: string; range: string },
  min: number,
  max: number,
) {
  return z.unknown().transform((input, ctx): number => {
    const reading = readWholeNumber(input);
    if (reading.kind !== "integer") {
      ctx.issues.push({ code: "custom", message: messages[reading.kind], input });
      return z.NEVER;
    }
    if (reading.value < min || reading.value > max) {
      ctx.issues.push({ code: "custom", message: messages.range, input });
      return z.NEVER;
    }
    return reading.value;
  });
}

const CONFIDENCE_MESSAGE = "Choose a confidence rating from 1 to 5.";

// Stored and typed confidence: an integer from 1 to 5.
export const ConfidenceSchema = z
  .number({ error: CONFIDENCE_MESSAGE })
  .int({ error: CONFIDENCE_MESSAGE })
  .min(1, { error: CONFIDENCE_MESSAGE })
  .max(5, { error: CONFIDENCE_MESSAGE })
  .refine((value): value is Confidence => value >= 1 && value <= 5, { error: CONFIDENCE_MESSAGE });

const confidenceInputField = wholeNumberField(
  {
    missing: CONFIDENCE_MESSAGE,
    invalid: CONFIDENCE_MESSAGE,
    fraction: CONFIDENCE_MESSAGE,
    range: CONFIDENCE_MESSAGE,
  },
  1,
  5,
).pipe(ConfidenceSchema);

const UNSAFE_MESSAGE = "Text contains control or direction-override characters.";
function isSafeText(text: string): boolean {
  return stripUnsafeText(text) === text;
}

const DateKeySchema = z.string().refine(isSupportedDate, { error: "Enter a real date (YYYY-MM-DD)." });
const IdSchema = z.string().min(1).max(MAX_ID_LENGTH);
const TimestampSchema = z.number().int().nonnegative();

// ---------------------------------------------------------------- study entry (form input)

export interface StudyEntryData {
  date: string;
  subject: string;
  topic: string;
  minutes: number;
  confidence: Confidence;
}

const MINUTES_RANGE_MESSAGE = `Enter minutes between ${MIN_SESSION_MINUTES} and ${MAX_SESSION_MINUTES}.`;

function dateField(todayKey: string) {
  return z.unknown().transform((input, ctx): string => {
    const fail = (message: string): never => {
      ctx.issues.push({ code: "custom", message, input });
      return z.NEVER;
    };
    if (typeof input !== "string" || input.trim() === "") return fail("Choose a date.");
    const date = input.trim();
    if (!isValidDateKey(date)) return fail("Enter a real calendar date (YYYY-MM-DD).");
    if (date < MIN_DATE_KEY) return fail("Dates before 1 January 2020 are not supported.");
    if (isFutureDate(date, todayKey)) return fail("The date cannot be in the future.");
    return date;
  });
}

function subjectField() {
  return z.unknown().transform((input, ctx): string => {
    const text = typeof input === "string" ? normalizeSubjectText(input) : "";
    if (text === "") {
      ctx.issues.push({ code: "custom", message: "Enter a subject.", input });
      return z.NEVER;
    }
    if (text.length > MAX_SUBJECT_LENGTH) {
      ctx.issues.push({
        code: "custom",
        message: `Subject must be ${MAX_SUBJECT_LENGTH} characters or fewer.`,
        input,
      });
      return z.NEVER;
    }
    return text;
  });
}

function topicField() {
  return z.unknown().transform((input, ctx): string => {
    if (input === undefined || input === null) return "";
    if (typeof input !== "string") {
      ctx.issues.push({ code: "custom", message: "Topic must be text.", input });
      return z.NEVER;
    }
    const text = normalizeSubjectText(input);
    if (text.length > MAX_TOPIC_LENGTH) {
      ctx.issues.push({
        code: "custom",
        message: `Topic must be ${MAX_TOPIC_LENGTH} characters or fewer.`,
        input,
      });
      return z.NEVER;
    }
    return text;
  });
}

const minutesField = wholeNumberField(
  {
    missing: "Enter the minutes you studied.",
    invalid: "Enter minutes as a whole number, for example 45.",
    fraction: "Minutes must be a whole number with no decimals.",
    range: MINUTES_RANGE_MESSAGE,
  },
  MIN_SESSION_MINUTES,
  MAX_SESSION_MINUTES,
);

// Reads only the five known fields, so a missing key reaches the field's own
// message and unknown keys (including "__proto__") are never looked at.
function pickEntryFields(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return input;
  const record = input as Record<string, unknown>;
  return {
    date: record.date,
    subject: record.subject,
    topic: record.topic,
    minutes: record.minutes,
    confidence: record.confidence,
  };
}

// "Today" is injected so validation is deterministic in tests.
export function makeStudyEntrySchema(todayKey: string) {
  return z.preprocess(
    pickEntryFields,
    z.object({
      date: dateField(todayKey),
      subject: subjectField(),
      topic: topicField(),
      minutes: minutesField,
      confidence: confidenceInputField,
    }),
  );
}

export function validateStudyEntry(input: unknown, todayKey: string): ValidationResult<StudyEntryData> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { form: "Fill in the study entry form." } };
  }
  return parseWithFieldErrors<StudyEntryData>(makeStudyEntrySchema(todayKey), input);
}

// ---------------------------------------------------------------- weekly goal

// Hours (decimals allowed) to whole minutes. Null when outside 0 < hours <= 168
// or when the value rounds to zero minutes.
export function hoursToMinutes(hours: number): number | null {
  if (typeof hours !== "number" || !Number.isFinite(hours)) return null;
  if (hours <= 0 || hours > MAX_HOURS_PER_WEEK) return null;
  const minutes = Math.round(hours * 60);
  return minutes >= 1 && minutes <= MAX_WEEKLY_GOAL_MINUTES ? minutes : null;
}

// "10 h", "1 h 30 min", "45 min".
export function minutesToHoursLabel(minutes: number): string {
  const whole = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const HOURS_MESSAGE = `Enter hours greater than 0 and at most ${MAX_HOURS_PER_WEEK}.`;
const HOURS_TEXT = /^(\d+(\.\d*)?|\.\d+)$/;

// Accepts a number or a numeric string from a form field. Returns whole minutes.
export function validateWeeklyGoalHours(input: unknown): ValidationResult<number> {
  let hours: number | null = null;
  if (typeof input === "number") hours = input;
  else if (typeof input === "string" && HOURS_TEXT.test(input.trim())) hours = Number(input.trim());
  const minutes = hours === null ? null : hoursToMinutes(hours);
  return minutes === null
    ? { ok: false, errors: { weeklyGoal: HOURS_MESSAGE } }
    : { ok: true, data: minutes };
}

export const WeeklyGoalMinutesSchema = z
  .number({ error: HOURS_MESSAGE })
  .int({ error: HOURS_MESSAGE })
  .min(1, { error: HOURS_MESSAGE })
  .max(MAX_WEEKLY_GOAL_MINUTES, { error: HOURS_MESSAGE });

// ---------------------------------------------------------------- stored records

export const StudySessionSchema = z
  .object({
    id: IdSchema,
    date: DateKeySchema,
    subject: z.string().min(1).max(MAX_SUBJECT_LENGTH).refine(isSafeText, { error: UNSAFE_MESSAGE }),
    subjectKey: z.string().min(1).max(MAX_SUBJECT_LENGTH),
    topic: z.string().max(MAX_TOPIC_LENGTH).refine(isSafeText, { error: UNSAFE_MESSAGE }),
    minutes: z.number().int().min(MIN_SESSION_MINUTES).max(MAX_SESSION_MINUTES),
    selfReportedConfidence: ConfidenceSchema,
    verifiedConfidence: ConfidenceSchema.optional(),
    auditNote: z.string().max(MAX_NOTE_LENGTH).optional(),
    auditAt: TimestampSchema.optional(),
    chapterId: IdSchema.optional(),
    createdAt: TimestampSchema,
    updatedAt: TimestampSchema,
  })
  .refine((session) => session.subjectKey === makeSubjectKey(session.subject), {
    error: "subjectKey must be derived from subject.",
    path: ["subjectKey"],
  });

export const WeaknessNoteSchema = z.object({
  id: IdSchema,
  subject: z.string().trim().min(1).max(MAX_SUBJECT_LENGTH),
  topic: z.string().trim().max(MAX_TOPIC_LENGTH),
  note: z.string().trim().min(1).max(MAX_NOTE_LENGTH),
  source: z.enum(["student", "quiz", "coach", "feynman"]),
  createdAt: TimestampSchema,
  resolvedAt: TimestampSchema.optional(),
});

export const IntensitySchema = z.enum(["steady", "moderate", "intensive"]);

const EXAM_NAME_MESSAGE = "Enter a name for the exam.";

export const ExamProfileSchema = z
  .object({
    enabled: z.boolean(),
    examName: z
      .string({ error: EXAM_NAME_MESSAGE })
      .trim()
      .max(MAX_EXAM_NAME_LENGTH, { error: `Exam name must be ${MAX_EXAM_NAME_LENGTH} characters or fewer.` }),
    examDate: z
      .string()
      .refine(isSupportedDate, { error: "Enter a real exam date (YYYY-MM-DD)." })
      .nullable(),
    targetOutcome: z
      .string({ error: "Target must be text." })
      .trim()
      .max(MAX_TARGET_OUTCOME_LENGTH, {
        error: `Target must be ${MAX_TARGET_OUTCOME_LENGTH} characters or fewer.`,
      }),
    intensity: IntensitySchema,
    dailyAvailableMinutes: z
      .number({ error: `Enter daily minutes between 1 and ${MAX_SESSION_MINUTES}.` })
      .int({ error: "Daily minutes must be a whole number." })
      .min(1, { error: `Enter daily minutes between 1 and ${MAX_SESSION_MINUTES}.` })
      .max(MAX_SESSION_MINUTES, { error: `Enter daily minutes between 1 and ${MAX_SESSION_MINUTES}.` }),
    weaknessNotes: z.array(WeaknessNoteSchema).max(MAX_WEAKNESS_NOTES),
  })
  .refine((profile) => !profile.enabled || profile.examName.length > 0, {
    error: EXAM_NAME_MESSAGE,
    path: ["examName"],
  });

export function validateExamProfile(input: unknown) {
  const result = parseWithFieldErrors(ExamProfileSchema, input);
  // The name check above runs only when every other field is valid. Without this, a blank name
  // would go unmentioned while another field is wrong, and the student would fix one thing at a time.
  if (!result.ok && typeof input === "object" && input !== null && !Array.isArray(input)) {
    const { enabled, examName } = input as { enabled?: unknown; examName?: unknown };
    if (enabled === true && typeof examName === "string" && examName.trim() === "" && !("examName" in result.errors)) {
      return { ok: false as const, errors: { ...result.errors, examName: EXAM_NAME_MESSAGE } };
    }
  }
  return result;
}

export const StudyMethodSchema = z.enum(["rebuild", "guided_practice", "focused_drill", "timed_recall"]);

export const AdaptivePlanItemSchema = z.object({
  id: IdSchema,
  date: DateKeySchema,
  subject: z.string().trim().min(1).max(MAX_SUBJECT_LENGTH),
  topic: z.string().trim().max(MAX_TOPIC_LENGTH),
  recommendedMinutes: z.number().int().min(1).max(MAX_SESSION_MINUTES),
  method: StudyMethodSchema,
  reason: z.string().max(MAX_TEXT_LENGTH),
  youtubeSearchQuery: z.string().max(MAX_TOPIC_LENGTH * 2).optional(),
  status: z.enum(["planned", "completed", "skipped"]),
  createdAt: TimestampSchema,
});

export const AdaptivePlanSchema = z.object({
  id: IdSchema,
  mode: z.enum(["standard", "rebalanced"]),
  generatedAt: TimestampSchema,
  planningStartDate: DateKeySchema,
  planningEndDate: DateKeySchema,
  summary: z.string().max(MAX_TEXT_LENGTH * 2),
  items: z.array(AdaptivePlanItemSchema).max(MAX_PLAN_ITEMS),
  basedOnSessionIds: z.array(IdSchema).max(MAX_PLAN_ITEMS * 10),
});

export const FocusTimerStateSchema = z.object({
  selectedSubject: z.string().max(MAX_SUBJECT_LENGTH).optional(),
  selectedTopic: z.string().max(MAX_TOPIC_LENGTH).optional(),
  presetMinutes: z.number().int().min(MIN_FOCUS_PRESET_MINUTES).max(MAX_FOCUS_PRESET_MINUTES),
  lastUsedAt: TimestampSchema.optional(),
});

export const PreferencesSchema = z.object({
  hasLoadedSampleData: z.boolean(),
  analyticsWindowDays: z
    .number()
    .int()
    .min(MIN_ANALYTICS_WINDOW_DAYS)
    .max(MAX_ANALYTICS_WINDOW_DAYS),
});

export const ChapterSchema = z.object({
  id: IdSchema,
  title: z.string().min(1).max(MAX_CHAPTER_TITLE_LENGTH).refine(isSafeText, { error: UNSAFE_MESSAGE }),
  progress: z.number().int().min(0).max(100),
});

// Optional and additive. Keys are subject keys; chapter ids are unique across the whole syllabus.
export const SyllabusSchema = z
  .record(z.string().min(1).max(MAX_SUBJECT_LENGTH), z.array(ChapterSchema).max(MAX_CHAPTERS_PER_SUBJECT))
  .refine((syllabus) => Object.keys(syllabus).length <= MAX_SYLLABUS_SUBJECTS, {
    error: "Too many subjects in the syllabus.",
  })
  .refine((syllabus) => Object.keys(syllabus).every((key) => key === makeSubjectKey(key)), {
    error: "Syllabus keys must be subject keys.",
  })
  .refine(
    (syllabus) => {
      const ids = Object.values(syllabus).flatMap((chapters) => chapters.map((chapter) => chapter.id));
      return new Set(ids).size === ids.length;
    },
    { error: "Chapter ids must be unique." },
  );

export const STORAGE_SCHEMA_VERSION = 1;

export const StudySprintStateSchema = z
  .object({
    schemaVersion: z.literal(STORAGE_SCHEMA_VERSION),
    weeklyGoalMinutes: WeeklyGoalMinutesSchema,
    sessions: z.array(StudySessionSchema).max(MAX_STORED_SESSIONS),
    examProfile: ExamProfileSchema,
    activePlan: AdaptivePlanSchema.nullable(),
    planHistory: z.array(AdaptivePlanSchema).max(MAX_PLAN_HISTORY),
    focusTimer: FocusTimerStateSchema,
    preferences: PreferencesSchema,
    syllabus: SyllabusSchema.optional(),
  })
  .refine((state) => new Set(state.sessions.map((session) => session.id)).size === state.sessions.length, {
    error: "Session ids must be unique.",
    path: ["sessions"],
  });

// `todayKey` is the local date key. A saved session dated more than one day after it can only come from
// edited data, so the whole value goes to the recovery path like any other invalid stored data.
// One day of margin is allowed: a device moved to an earlier time zone sees its own newest entry as "tomorrow".
export function parseStoredState(input: unknown, todayKey?: string): StudySprintState | null {
  const result = StudySprintStateSchema.safeParse(input);
  if (!result.success) return null;
  if (todayKey !== undefined) {
    const latestAllowed = addLocalDays(todayKey, 1);
    if (result.data.sessions.some((session) => isFutureDate(session.date, latestAllowed))) return null;
  }
  return result.data;
}

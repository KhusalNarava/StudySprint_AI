// Canonical domain types. Source: docs/TRD.md section 4.1 and 8.2.
// Dates are local calendar keys ("YYYY-MM-DD"). Timestamps are epoch milliseconds.

export type Confidence = 1 | 2 | 3 | 4 | 5;
export type Intensity = "steady" | "moderate" | "intensive";
export type PlanMode = "standard" | "rebalanced";
export type StudyMethod = "rebuild" | "guided_practice" | "focused_drill" | "timed_recall";

export interface StudySession {
  id: string;
  date: string; // Local YYYY-MM-DD
  subject: string; // Display value, 1..60 chars
  subjectKey: string; // Normalized grouping key
  topic: string; // Optional, 0..100 chars
  minutes: number; // Integer, 1..1440
  selfReportedConfidence: Confidence;
  verifiedConfidence?: Confidence;
  auditNote?: string;
  auditAt?: number;
  chapterId?: string; // Optional link to a chapter in the subject's syllabus
  createdAt: number; // Epoch milliseconds
  updatedAt: number;
}

export interface Chapter {
  id: string;
  title: string; // 1..100 chars
  progress: number; // Integer, 0..100. 100 means done.
}

// Chapters per subject, keyed by subjectKey. A missing subject means no chapters.
export type Syllabus = { [subjectKey: string]: Chapter[] };

export interface WeaknessNote {
  id: string;
  subject: string;
  topic: string;
  note: string;
  source: "student" | "quiz" | "coach" | "feynman";
  createdAt: number;
  resolvedAt?: number;
}

export interface ExamProfile {
  enabled: boolean;
  examName: string;
  examDate: string | null;
  targetOutcome: string; // e.g. "98 percentile"; preserve unit as text in v1
  intensity: Intensity;
  dailyAvailableMinutes: number;
  weaknessNotes: WeaknessNote[];
}

export interface AdaptivePlanItem {
  id: string;
  date: string; // Local YYYY-MM-DD
  subject: string;
  topic: string;
  recommendedMinutes: number;
  method: StudyMethod;
  reason: string;
  youtubeSearchQuery?: string;
  status: "planned" | "completed" | "skipped";
  createdAt: number;
}

export interface AdaptivePlan {
  id: string;
  mode: PlanMode;
  generatedAt: number;
  planningStartDate: string;
  planningEndDate: string;
  summary: string;
  items: AdaptivePlanItem[];
  basedOnSessionIds: string[];
}

export interface FocusTimerState {
  selectedSubject?: string;
  selectedTopic?: string;
  presetMinutes: number;
  lastUsedAt?: number;
}

export interface StudySprintState {
  schemaVersion: 1;
  weeklyGoalMinutes: number; // Default 600; valid 1..10080
  sessions: StudySession[];
  examProfile: ExamProfile;
  activePlan: AdaptivePlan | null;
  planHistory: AdaptivePlan[]; // Bounded: latest 10 plans
  focusTimer: FocusTimerState;
  preferences: {
    hasLoadedSampleData: boolean;
    analyticsWindowDays: number; // Default 30
  };
  syllabus?: Syllabus; // Optional and additive: missing equals no chapters
}

export interface ContextDigest {
  generatedAt: number;
  today: string;
  weeklyGoalMinutes: number;
  weeklyLoggedMinutes: number;
  remainingGoalMinutes: number;
  subjectBreakdown: Array<{
    subject: string;
    minutes: number;
    averageConfidence: number;
    lastStudiedDate: string;
    daysInactive: number;
    topics: Array<{ topic: string; effectiveConfidence: number }>;
  }>;
  weakestSubject?: { subject: string; averageConfidence: number };
  examProfile?: {
    examName: string;
    examDate: string | null;
    daysRemaining: number | null;
    targetOutcome: string;
    intensity: Intensity;
    dailyAvailableMinutes: number;
  };
  activeWeaknesses: Array<{ subject: string; topic: string; note: string }>;
  currentPlanSummary?: string;
  // Additive. Present only when the student has saved sessions.
  studyToday?: { subjectsStudied: number; dailyGoal: number; goalMet: boolean; currentStreak: number };
  // Additive. Present only when the student has added chapters. Subjects with the least done come first.
  syllabus?: Array<{
    subject: string;
    completedChapters: number;
    remainingChapters: number;
    syllabusPercent: number;
  }>;
}

// Analytics. Source: docs/TRD.md section 6.5 to 6.7, PRD 9.1 to 9.3, CONFLICT_LOG rows 14 and 15.
// Pure functions. "Today" is always a parameter. No network, no timers, no side effects.
// Every result is a planning aid built from the student's own records, not a measure of ability.

import { addLocalDays, daysBetweenLocalDates, isValidDateKey } from "./date";
import { MAX_ANALYTICS_WINDOW_DAYS, MIN_ANALYTICS_WINDOW_DAYS } from "./schemas";
import { effectiveConfidence, groupBySubject } from "./selectors";
import type { StudySession } from "./types";

export const DEFAULT_ANALYTICS_WINDOW_DAYS = 30;
// Confidence thresholds (TRD 6.5). Ratings are whole numbers, so an average of exactly
// 2.5 or 3.5 is exact in floating point (a correctly rounded division of small integers).
export const LOW_CONFIDENCE_MAX = 2.5;
export const HIGH_CONFIDENCE_MIN = 3.5;
export const MATRIX_MIN_SESSIONS_PER_SUBJECT = 2;
export const MATRIX_MIN_SUBJECTS = 2;
export const TRAJECTORY_MIN_SESSIONS = 6;
export const TRAJECTORY_GROUP_SIZE = 3;
export const TRAJECTORY_DELTA_THRESHOLD = 0.25;
// Averages of three whole numbers are multiples of 1/3, so a delta can never be exactly
// 0.25. The tolerance only protects the threshold comparison from rounding noise.
const DELTA_TOLERANCE = 1e-9;

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Oldest first: date, then createdAt, then id (so equal records still sort the same way).
function compareRecency(a: StudySession, b: StudySession): number {
  return compareText(a.date, b.date) || a.createdAt - b.createdAt || compareText(a.id, b.id);
}

// "2.25", "3", "4.33": at most two decimals, no trailing zeros.
export function formatAverage(value: number): string {
  return String(Number(value.toFixed(2)));
}

// ---------------------------------------------------------------- window

export interface AnalyticsWindow {
  start: string; // inclusive
  end: string; // inclusive, equals today
  days: number;
}

// shortcut: a non-integer or out-of-range day count is coerced (default 30, range 1..365)
// instead of throwing, because the value comes from stored preferences. Throws RangeError
// only when `today` is not a valid date key.
export function analyticsWindow(today: string, days: number = DEFAULT_ANALYTICS_WINDOW_DAYS): AnalyticsWindow {
  const safeDays = Number.isInteger(days)
    ? Math.min(MAX_ANALYTICS_WINDOW_DAYS, Math.max(MIN_ANALYTICS_WINDOW_DAYS, days))
    : DEFAULT_ANALYTICS_WINDOW_DAYS;
  return { start: addLocalDays(today, -(safeDays - 1)), end: today, days: safeDays };
}

export function sessionsInAnalyticsWindow(
  sessions: readonly StudySession[],
  today: string,
  days: number = DEFAULT_ANALYTICS_WINDOW_DAYS,
): StudySession[] {
  if (!isValidDateKey(today)) return [];
  const { start, end } = analyticsWindow(today, days);
  return sessions.filter((session) => session.date >= start && session.date <= end);
}

// Display name per subjectKey: the first spelling used (earliest createdAt), as selectors do.
function subjectNames(sessions: readonly StudySession[]): Map<string, string> {
  return new Map(groupBySubject(sessions).map((group) => [group.subjectKey, group.subject]));
}

// ---------------------------------------------------------------- subject stats

export interface SubjectStats {
  subjectKey: string;
  subject: string;
  minutes: number;
  sessions: number;
  averageConfidence: number; // raw average of effective confidence
  lastStudiedDate: string;
  latestEffectiveConfidence: number; // latest by date, then createdAt
}

interface Accumulator {
  minutes: number;
  count: number;
  confidenceSum: number;
  latest: StudySession;
}

function accumulate(sessions: readonly StudySession[]): Map<string, Accumulator> {
  const result = new Map<string, Accumulator>();
  for (const session of sessions) {
    const current = result.get(session.subjectKey);
    if (!current) {
      result.set(session.subjectKey, {
        minutes: session.minutes,
        count: 1,
        confidenceSum: effectiveConfidence(session),
        latest: session,
      });
      continue;
    }
    current.minutes += session.minutes;
    current.count += 1;
    current.confidenceSum += effectiveConfidence(session);
    if (compareRecency(session, current.latest) > 0) current.latest = session;
  }
  return result;
}

// Per subject inside the window, most minutes first (ties: subjectKey).
// Names come from the whole history so a subject keeps one spelling everywhere.
export function subjectStats(
  sessions: readonly StudySession[],
  today: string,
  days: number = DEFAULT_ANALYTICS_WINDOW_DAYS,
): SubjectStats[] {
  const names = subjectNames(sessions);
  const grouped = accumulate(sessionsInAnalyticsWindow(sessions, today, days));
  return [...grouped.entries()]
    .map(([subjectKey, value]) => ({
      subjectKey,
      subject: names.get(subjectKey) ?? subjectKey,
      minutes: value.minutes,
      sessions: value.count,
      averageConfidence: value.confidenceSum / value.count,
      lastStudiedDate: value.latest.date,
      latestEffectiveConfidence: effectiveConfidence(value.latest),
    }))
    .sort((a, b) => b.minutes - a.minutes || compareText(a.subjectKey, b.subjectKey));
}

// ---------------------------------------------------------------- effort vs confidence

export type Quadrant = "effort_trap" | "neglected_risk" | "stronghold" | "high_efficiency" | "developing";

export type MatrixReason =
  | "not_enough_data"
  | "middle_confidence"
  | "high_effort_low_confidence"
  | "low_effort_low_confidence"
  | "high_effort_high_confidence"
  | "low_effort_high_confidence";

export interface MatrixSubject {
  subjectKey: string;
  subject: string;
  quadrant: Quadrant;
  reason: MatrixReason;
  minutes: number;
  sessions: number;
  averageConfidence: number;
}

export interface EffortConfidenceMatrix {
  subjects: MatrixSubject[]; // most minutes first
  medianMinutes: number; // 0 when there is no data
  lowThreshold: number;
  highThreshold: number;
  minSessionsPerSubject: number;
  minSubjects: number;
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  if (sorted.length % 2 === 1) return upper;
  const lower = sorted[middle - 1] ?? 0;
  return (lower + upper) / 2;
}

// The median is taken over every subject with data in the window. A subject is classified
// only when it has at least 2 sessions AND at least 2 subjects qualify; otherwise every
// subject is "developing" with reason "not_enough_data".
export function effortConfidenceMatrix(
  sessions: readonly StudySession[],
  today: string,
  days: number = DEFAULT_ANALYTICS_WINDOW_DAYS,
): EffortConfidenceMatrix {
  const stats = subjectStats(sessions, today, days);
  const medianMinutes = median(stats.map((item) => item.minutes));
  const eligible = stats.filter((item) => item.sessions >= MATRIX_MIN_SESSIONS_PER_SUBJECT).length;
  const enoughSubjects = eligible >= MATRIX_MIN_SUBJECTS;

  const subjects = stats.map((item): MatrixSubject => {
    const base = {
      subjectKey: item.subjectKey,
      subject: item.subject,
      minutes: item.minutes,
      sessions: item.sessions,
      averageConfidence: item.averageConfidence,
    };
    if (!enoughSubjects || item.sessions < MATRIX_MIN_SESSIONS_PER_SUBJECT) {
      return { ...base, quadrant: "developing", reason: "not_enough_data" };
    }
    const highEffort = item.minutes >= medianMinutes;
    if (item.averageConfidence <= LOW_CONFIDENCE_MAX) {
      return highEffort
        ? { ...base, quadrant: "effort_trap", reason: "high_effort_low_confidence" }
        : { ...base, quadrant: "neglected_risk", reason: "low_effort_low_confidence" };
    }
    if (item.averageConfidence >= HIGH_CONFIDENCE_MIN) {
      return highEffort
        ? { ...base, quadrant: "stronghold", reason: "high_effort_high_confidence" }
        : { ...base, quadrant: "high_efficiency", reason: "low_effort_high_confidence" };
    }
    return { ...base, quadrant: "developing", reason: "middle_confidence" };
  });

  return {
    subjects,
    medianMinutes,
    lowThreshold: LOW_CONFIDENCE_MAX,
    highThreshold: HIGH_CONFIDENCE_MIN,
    minSessionsPerSubject: MATRIX_MIN_SESSIONS_PER_SUBJECT,
    minSubjects: MATRIX_MIN_SUBJECTS,
  };
}

// ---------------------------------------------------------------- revision freshness

export interface SubjectFreshness {
  subjectKey: string;
  subject: string;
  freshness: number; // integer 0..100, an estimate and not measured memory
  daysSince: number; // calendar days since the latest session (never negative)
  latestEffectiveConfidence: number;
  lastStudiedDate: string;
}

// halfLife = 2 + 2 * confidence (4..12 days). freshness = round(100 * 0.5 ^ (daysSince / halfLife)).
// Uses all history. A session dated after today counts as 0 days ago.
export function revisionFreshness(sessions: readonly StudySession[], today: string): SubjectFreshness[] {
  if (!isValidDateKey(today)) return [];
  const names = subjectNames(sessions);
  return [...accumulate(sessions).entries()]
    .map(([subjectKey, value]) => {
      const confidence = effectiveConfidence(value.latest);
      const daysSince = Math.max(0, daysBetweenLocalDates(value.latest.date, today));
      const halfLife = 2 + 2 * confidence;
      const raw = Math.round(100 * Math.pow(0.5, daysSince / halfLife));
      return {
        subjectKey,
        subject: names.get(subjectKey) ?? subjectKey,
        freshness: Math.min(100, Math.max(0, raw)),
        daysSince,
        latestEffectiveConfidence: confidence,
        lastStudiedDate: value.latest.date,
      };
    })
    .sort((a, b) => a.freshness - b.freshness || b.daysSince - a.daysSince || compareText(a.subjectKey, b.subjectKey));
}

// ---------------------------------------------------------------- confidence trajectory

export type TrajectoryDirection = "improving" | "flat" | "declining";

export type ConfidenceTrajectory =
  | {
      status: "building_baseline";
      subjectKey: string;
      subject: string;
      sessionsHave: number;
      sessionsNeeded: number;
    }
  | {
      status: "ready";
      subjectKey: string;
      subject: string;
      sessionsHave: number;
      recentAverage: number; // latest 3
      previousAverage: number; // the 3 before them
      delta: number;
      direction: TrajectoryDirection;
    };

export function trajectoryDirection(delta: number): TrajectoryDirection {
  if (delta >= TRAJECTORY_DELTA_THRESHOLD - DELTA_TOLERANCE) return "improving";
  if (delta <= -TRAJECTORY_DELTA_THRESHOLD + DELTA_TOLERANCE) return "declining";
  return "flat";
}

// Needs at least 6 sessions of the subject inside the window; compares the latest 3 with
// the 3 before them. Sums are whole numbers, so only the final division is not exact.
export function confidenceTrajectory(
  sessions: readonly StudySession[],
  today: string,
  days: number = DEFAULT_ANALYTICS_WINDOW_DAYS,
): ConfidenceTrajectory[] {
  const names = subjectNames(sessions);
  const bySubject = new Map<string, StudySession[]>();
  for (const session of sessionsInAnalyticsWindow(sessions, today, days)) {
    const list = bySubject.get(session.subjectKey);
    if (list) list.push(session);
    else bySubject.set(session.subjectKey, [session]);
  }

  return [...bySubject.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .map(([subjectKey, list]): ConfidenceTrajectory => {
      const subject = names.get(subjectKey) ?? subjectKey;
      if (list.length < TRAJECTORY_MIN_SESSIONS) {
        return {
          status: "building_baseline",
          subjectKey,
          subject,
          sessionsHave: list.length,
          sessionsNeeded: TRAJECTORY_MIN_SESSIONS,
        };
      }
      const ratings = [...list].sort(compareRecency).map(effectiveConfidence);
      const recent = ratings.slice(-TRAJECTORY_GROUP_SIZE);
      const previous = ratings.slice(-2 * TRAJECTORY_GROUP_SIZE, -TRAJECTORY_GROUP_SIZE);
      const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
      const recentAverage = sum(recent) / TRAJECTORY_GROUP_SIZE;
      const previousAverage = sum(previous) / TRAJECTORY_GROUP_SIZE;
      const delta = (sum(recent) - sum(previous)) / TRAJECTORY_GROUP_SIZE;
      return {
        status: "ready",
        subjectKey,
        subject,
        sessionsHave: list.length,
        recentAverage,
        previousAverage,
        delta,
        direction: trajectoryDirection(delta),
      };
    });
}

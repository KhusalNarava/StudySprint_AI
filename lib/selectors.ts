// Derived values. Source: docs/TRD.md section 6.1 to 6.4, PRD 8.4 to 8.6.
// Pure functions. "Today" is always a parameter, so results are deterministic.

import { daysBetweenLocalDates, isValidDateKey, isWithinRollingSevenDays } from "./date";
import { makeSubjectKey } from "./schemas";
import { titleCaseSubject } from "./subject-name";
import type { AdaptivePlan, StudySession, StudySprintState } from "./types";

export const DEFAULT_INACTIVITY_THRESHOLD_DAYS = 3;

// ---------------------------------------------------------------- basics

// verifiedConfidence ?? selfReportedConfidence. The original self rating is never changed.
export function effectiveConfidence(session: StudySession): number {
  return session.verifiedConfidence ?? session.selfReportedConfidence;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Display name for a subject key: the first spelling used (earliest createdAt).
function displayNames(sessions: readonly StudySession[]): Map<string, string> {
  const first = new Map<string, StudySession>();
  for (const session of sessions) {
    const current = first.get(session.subjectKey);
    if (!current || session.createdAt < current.createdAt) first.set(session.subjectKey, session);
  }
  const names = new Map<string, string>();
  for (const [key, session] of first) names.set(key, titleCaseSubject(session.subject));
  return names;
}

function sessionsInWindow(sessions: readonly StudySession[], today: string): StudySession[] {
  return sessions.filter((session) => isWithinRollingSevenDays(session.date, today));
}

// ---------------------------------------------------------------- history

// Newest first: date descending, then createdAt descending. Returns a new array.
export function sortHistory(sessions: readonly StudySession[]): StudySession[] {
  return [...sessions].sort((a, b) => compareText(b.date, a.date) || b.createdAt - a.createdAt);
}

export interface SessionFilters {
  subjectKey?: string;
  from?: string;
  to?: string;
  query?: string;
}

function activeDate(value: string | undefined): string | null {
  return typeof value === "string" && isValidDateKey(value) ? value : null;
}

function activeText(value: string | undefined): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? null : text;
}

// All active filters apply together (AND). Order of the input is kept.
export function filterSessions(sessions: readonly StudySession[], filters: SessionFilters): StudySession[] {
  const subject = activeText(filters.subjectKey);
  const subjectKey = subject === null ? null : makeSubjectKey(subject);
  const from = activeDate(filters.from);
  const to = activeDate(filters.to);
  const query = activeText(filters.query)?.toLowerCase() ?? null;

  return sessions.filter((session) => {
    if (subjectKey !== null && session.subjectKey !== subjectKey) return false;
    if (from !== null && session.date < from) return false;
    if (to !== null && session.date > to) return false;
    if (
      query !== null &&
      !session.subject.toLowerCase().includes(query) &&
      !session.topic.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });
}

// Number of filter fields in use (subject, from, to, search text).
export function activeFilterCount(filters: SessionFilters): number {
  return [
    activeText(filters.subjectKey),
    activeDate(filters.from),
    activeDate(filters.to),
    activeText(filters.query),
  ].filter((value) => value !== null).length;
}

export interface SubjectGroup {
  subjectKey: string;
  subject: string;
  sessions: StudySession[]; // newest first
  totalMinutes: number;
}

export function groupBySubject(sessions: readonly StudySession[]): SubjectGroup[] {
  const names = displayNames(sessions);
  const groups = new Map<string, StudySession[]>();
  for (const session of sessions) {
    const list = groups.get(session.subjectKey);
    if (list) list.push(session);
    else groups.set(session.subjectKey, [session]);
  }
  return [...groups.entries()]
    .map(([subjectKey, list]) => ({
      subjectKey,
      subject: names.get(subjectKey) ?? subjectKey,
      sessions: sortHistory(list),
      totalMinutes: list.reduce((sum, session) => sum + session.minutes, 0),
    }))
    .sort((a, b) => compareText(a.subjectKey, b.subjectKey));
}

// Existing subjects for the entry form, one per subjectKey, in alphabetical order.
// With a query, only subjects that contain it (case-insensitive) are returned.
export function subjectSuggestions(sessions: readonly StudySession[], query?: string): string[] {
  const needle = activeText(query)?.toLowerCase() ?? null;
  const names = displayNames(sessions);
  return [...names.entries()]
    .filter(([key]) => needle === null || key.includes(needle))
    .sort(([a], [b]) => compareText(a, b))
    .map(([, name]) => name);
}

// ---------------------------------------------------------------- rolling seven days

export function weeklyLoggedMinutes(sessions: readonly StudySession[], today: string): number {
  return sessionsInWindow(sessions, today).reduce((sum, session) => sum + session.minutes, 0);
}

export interface SubjectMinutes {
  subjectKey: string;
  subject: string;
  minutes: number;
}

// Minutes per subject in the rolling window, largest first.
export function minutesBySubject(sessions: readonly StudySession[], today: string): SubjectMinutes[] {
  const names = displayNames(sessions);
  const totals = new Map<string, number>();
  for (const session of sessionsInWindow(sessions, today)) {
    totals.set(session.subjectKey, (totals.get(session.subjectKey) ?? 0) + session.minutes);
  }
  return [...totals.entries()]
    .map(([subjectKey, minutes]) => ({ subjectKey, subject: names.get(subjectKey) ?? subjectKey, minutes }))
    .sort((a, b) => b.minutes - a.minutes || compareText(a.subjectKey, b.subjectKey));
}

export interface WeeklyProgress {
  loggedMinutes: number; // Never clamped: the student may exceed the goal.
  goalMinutes: number;
  percent: number; // round(ratio * 100), capped at 100
  remainingMinutes: number; // Never negative
}

export function weeklyProgress(
  state: Pick<StudySprintState, "sessions" | "weeklyGoalMinutes">,
  today: string,
): WeeklyProgress {
  const loggedMinutes = weeklyLoggedMinutes(state.sessions, today);
  const goalMinutes = state.weeklyGoalMinutes;
  const percent = goalMinutes > 0 ? Math.min(100, Math.round((loggedMinutes / goalMinutes) * 100)) : 0;
  return { loggedMinutes, goalMinutes, percent, remainingMinutes: Math.max(0, goalMinutes - loggedMinutes) };
}

export interface WeakestSubject {
  subject: string;
  averageConfidence: number;
  lowestRating: number;
  minutes: number;
  lastStudiedDate: string;
}

// Lowest average effective confidence inside the rolling window.
// Ties: fewer minutes, then the older latest session date, then subject key (stable order).
export function weakestSubject(sessions: readonly StudySession[], today: string): WeakestSubject | null {
  const names = displayNames(sessions);
  const stats = new Map<
    string,
    { sum: number; count: number; lowest: number; minutes: number; last: string }
  >();
  for (const session of sessionsInWindow(sessions, today)) {
    const rating = effectiveConfidence(session);
    const current = stats.get(session.subjectKey);
    if (current) {
      current.sum += rating;
      current.count += 1;
      current.lowest = Math.min(current.lowest, rating);
      current.minutes += session.minutes;
      if (session.date > current.last) current.last = session.date;
    } else {
      stats.set(session.subjectKey, {
        sum: rating,
        count: 1,
        lowest: rating,
        minutes: session.minutes,
        last: session.date,
      });
    }
  }

  const ranked = [...stats.entries()]
    .map(([key, value]) => ({ key, ...value, average: value.sum / value.count }))
    .sort(
      (a, b) =>
        a.average - b.average ||
        a.minutes - b.minutes ||
        compareText(a.last, b.last) ||
        compareText(a.key, b.key),
    );
  const winner = ranked[0];
  if (!winner) return null;
  return {
    subject: names.get(winner.key) ?? winner.key,
    averageConfidence: winner.average,
    lowestRating: winner.lowest,
    minutes: winner.minutes,
    lastStudiedDate: winner.last,
  };
}

// ---------------------------------------------------------------- inactivity

export interface SubjectLastStudied {
  subjectKey: string;
  subject: string;
  lastStudiedDate: string;
}

// Latest session date per subject across ALL history, ordered by subjectKey.
export function lastStudiedBySubject(sessions: readonly StudySession[]): SubjectLastStudied[] {
  const names = displayNames(sessions);
  const latest = new Map<string, string>();
  for (const session of sessions) {
    const current = latest.get(session.subjectKey);
    if (current === undefined || session.date > current) latest.set(session.subjectKey, session.date);
  }
  return [...latest.entries()]
    .map(([subjectKey, lastStudiedDate]) => ({
      subjectKey,
      subject: names.get(subjectKey) ?? subjectKey,
      lastStudiedDate,
    }))
    .sort((a, b) => compareText(a.subjectKey, b.subjectKey));
}

export interface InactiveSubject {
  subject: string;
  subjectKey: string;
  daysInactive: number;
}

// Subjects whose last session is at least `threshold` calendar days ago, longest gap first.
// Computed from data on every call, so an alert disappears as soon as a new session arrives.
export function inactiveSubjects(
  sessions: readonly StudySession[],
  today: string,
  threshold: number = DEFAULT_INACTIVITY_THRESHOLD_DAYS,
): InactiveSubject[] {
  return lastStudiedBySubject(sessions)
    .map(({ subject, subjectKey, lastStudiedDate }) => ({
      subject,
      subjectKey,
      daysInactive: daysBetweenLocalDates(lastStudiedDate, today),
    }))
    .filter((item) => item.daysInactive >= threshold)
    .sort((a, b) => b.daysInactive - a.daysInactive || compareText(a.subjectKey, b.subjectKey));
}

// ---------------------------------------------------------------- exam and plan

export type ExamCountdown =
  | { kind: "none"; days: 0 }
  | { kind: "days"; days: number } // days > 0
  | { kind: "today"; days: 0 }
  | { kind: "passed"; days: number }; // days < 0 (negative: days since the exam)

export function examDaysRemaining(examDate: string | null | undefined, today: string): ExamCountdown {
  if (typeof examDate !== "string" || !isValidDateKey(examDate) || !isValidDateKey(today)) {
    return { kind: "none", days: 0 };
  }
  const days = daysBetweenLocalDates(today, examDate);
  if (days === 0) return { kind: "today", days: 0 };
  return days > 0 ? { kind: "days", days } : { kind: "passed", days };
}

export interface PlanCompletion {
  total: number;
  completed: number;
  skipped: number;
  percent: number; // completed / total, rounded; 0 for an empty or missing plan
}

export function planCompletion(plan: AdaptivePlan | null | undefined): PlanCompletion {
  const items = plan?.items ?? [];
  const completed = items.filter((item) => item.status === "completed").length;
  const skipped = items.filter((item) => item.status === "skipped").length;
  const percent = items.length === 0 ? 0 : Math.round((completed / items.length) * 100);
  return { total: items.length, completed, skipped, percent };
}

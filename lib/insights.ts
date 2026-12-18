// Deterministic insight cards. Source: TRD 6.8, PRD 9.4, CONFLICT_LOG row 14.
// Rule-based, offline, computed on every call. Wording is calm and never causal.
// Every card lists the numbers and dates that triggered it. No subject or number is
// written here: all of them are read from the student's records.

import { formatDuration } from "./alerts";
import {
  DEFAULT_ANALYTICS_WINDOW_DAYS,
  LOW_CONFIDENCE_MAX,
  HIGH_CONFIDENCE_MIN,
  effortConfidenceMatrix,
  formatAverage,
  sessionsInAnalyticsWindow,
  subjectStats,
} from "./analytics";
import { daysBetweenLocalDates, formatDisplayDate, isValidDateKey, isWithinRollingSevenDays } from "./date";
import { DEFAULT_INACTIVITY_THRESHOLD_DAYS, effectiveConfidence, minutesBySubject, weakestSubject, weeklyProgress } from "./selectors";
import type { StudySprintState } from "./types";

export const MAX_INSIGHT_CARDS = 3;
export const INSIGHT_MIN_SESSIONS = 3;
export const INSIGHT_WINDOW_DAYS = DEFAULT_ANALYTICS_WINDOW_DAYS;
export const TIME_SHARE_PERCENT = 40;

export type InsightKind =
  | "neglected_low_confidence"
  | "effort_trap"
  | "time_share_high_confidence"
  | "goal_gap_shift";

export interface InsightAction {
  kind: "open_history" | "open_subject" | "open_alerts";
  subjectKey?: string;
}

export interface InsightCard {
  id: string;
  kind: InsightKind;
  title: string;
  body: string;
  evidence: string[];
  action?: InsightAction;
}

export type InsightState = Pick<StudySprintState, "sessions" | "weeklyGoalMinutes">;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

function windowLabel(): string {
  return `last ${INSIGHT_WINDOW_DAYS} days`;
}

// How many sessions the insights need, and how many exist in the window.
// `needed` is the minimum total. When have >= needed and the list is still empty,
// nothing in the data stands out yet.
export function insightsEmptyReason(state: InsightState, today: string): { needed: number; have: number } {
  return {
    needed: INSIGHT_MIN_SESSIONS,
    have: sessionsInAnalyticsWindow(state.sessions, today, INSIGHT_WINDOW_DAYS).length,
  };
}

// Rounds a suggested time shift to 5 minutes, never above the remaining gap.
function suggestedShiftMinutes(remaining: number): number {
  const half = Math.ceil(remaining / 2 / 5) * 5;
  return Math.min(remaining, Math.max(15, half));
}

export function generateInsights(state: InsightState, today: string): InsightCard[] {
  if (!isValidDateKey(today)) return [];
  if (insightsEmptyReason(state, today).have < INSIGHT_MIN_SESSIONS) return [];

  const cards: InsightCard[] = [];
  const stats = subjectStats(state.sessions, today, INSIGHT_WINDOW_DAYS);
  const matrix = effortConfidenceMatrix(state.sessions, today, INSIGHT_WINDOW_DAYS);
  const daysInactive = (lastDate: string) => daysBetweenLocalDates(lastDate, today);
  const used = new Set<string>();

  // 1. Low confidence and either not studied recently or little time.
  const neglected = stats
    .filter((item) => {
      if (item.averageConfidence > LOW_CONFIDENCE_MAX) return false;
      return (
        daysInactive(item.lastStudiedDate) >= DEFAULT_INACTIVITY_THRESHOLD_DAYS ||
        item.minutes < matrix.medianMinutes
      );
    })
    .sort(
      (a, b) =>
        a.averageConfidence - b.averageConfidence ||
        daysInactive(b.lastStudiedDate) - daysInactive(a.lastStudiedDate) ||
        (a.subjectKey < b.subjectKey ? -1 : 1),
    )[0];
  if (neglected) {
    used.add(neglected.subjectKey);
    const gap = daysInactive(neglected.lastStudiedDate);
    const inactive = gap >= DEFAULT_INACTIVITY_THRESHOLD_DAYS;
    cards.push({
      id: `neglected:${neglected.subjectKey}`,
      kind: "neglected_low_confidence",
      title: `${neglected.subject} may need attention`,
      body: inactive
        ? `Your average confidence in ${neglected.subject} is ${formatAverage(neglected.averageConfidence)} out of 5, and it was last studied ${plural(gap, "day")} ago. A short revision session could help.`
        : `Your average confidence in ${neglected.subject} is ${formatAverage(neglected.averageConfidence)} out of 5, and it has had less time than the typical subject. A little more time could help.`,
      evidence: [
        `Average confidence: ${formatAverage(neglected.averageConfidence)} (${plural(neglected.sessions, "session")}, ${windowLabel()})`,
        `Time logged: ${formatDuration(neglected.minutes)} (median across subjects: ${formatDuration(matrix.medianMinutes)})`,
        `Last studied: ${formatDisplayDate(neglected.lastStudiedDate)} (${plural(gap, "day")} ago)`,
      ],
      action: { kind: "open_subject", subjectKey: neglected.subjectKey },
    });
  }

  // 2. Effort Trap: high effort, low confidence (needs enough data, see the matrix).
  const trap = matrix.subjects
    .filter((item) => item.quadrant === "effort_trap" && !used.has(item.subjectKey))
    .sort((a, b) => b.minutes - a.minutes || (a.subjectKey < b.subjectKey ? -1 : 1))[0];
  if (trap) {
    used.add(trap.subjectKey);
    cards.push({
      id: `effort_trap:${trap.subjectKey}`,
      kind: "effort_trap",
      title: `${trap.subject} has had a lot of time, with low confidence`,
      body: `You logged ${formatDuration(trap.minutes)} on ${trap.subject} in the ${windowLabel()}, and your average confidence is ${formatAverage(trap.averageConfidence)} out of 5. This may mean a different way of studying it is worth trying.`,
      evidence: [
        `Time logged: ${formatDuration(trap.minutes)} (median across subjects: ${formatDuration(matrix.medianMinutes)})`,
        `Average confidence: ${formatAverage(trap.averageConfidence)} (${plural(trap.sessions, "session")}, ${windowLabel()})`,
      ],
      action: { kind: "open_subject", subjectKey: trap.subjectKey },
    });
  }

  // 3. A large share of this week's time with high confidence.
  const weekMinutes = minutesBySubject(state.sessions, today);
  const weekTotal = weekMinutes.reduce((sum, item) => sum + item.minutes, 0);
  const top = weekMinutes[0];
  if (top && weekTotal > 0 && top.minutes * 100 >= TIME_SHARE_PERCENT * weekTotal && !used.has(top.subjectKey)) {
    const ratings = state.sessions
      .filter((session) => session.subjectKey === top.subjectKey && isWithinRollingSevenDays(session.date, today))
      .map(effectiveConfidence);
    const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
    if (ratings.length > 0 && average >= HIGH_CONFIDENCE_MIN) {
      used.add(top.subjectKey);
      const share = Math.round((top.minutes * 100) / weekTotal);
      cards.push({
        id: `time_share:${top.subjectKey}`,
        kind: "time_share_high_confidence",
        title: `${top.subject} is going well this week`,
        body: `${top.subject} took ${share}% of your study time this week and your average confidence in it is ${formatAverage(average)} out of 5. If you want to rebalance, part of that time could go to a subject with lower confidence.`,
        evidence: [
          `This week: ${formatDuration(top.minutes)} of ${formatDuration(weekTotal)} (${share}%)`,
          `Average confidence this week: ${formatAverage(average)} (${plural(ratings.length, "session")})`,
        ],
        action: { kind: "open_history", subjectKey: top.subjectKey },
      });
    }
  }

  // 4. Goal gap with a realistic shift toward the weakest subject of the week.
  const progress = weeklyProgress(state, today);
  const weakest = weakestSubject(state.sessions, today);
  if (progress.remainingMinutes > 0 && weakest) {
    const shift = suggestedShiftMinutes(progress.remainingMinutes);
    cards.push({
      id: "goal_shift",
      kind: "goal_gap_shift",
      title: "Part of the remaining time could go to your weakest subject",
      body: `You are ${formatDuration(progress.remainingMinutes)} short of this week's goal. You could use about ${formatDuration(shift)} of it on ${weakest.subject}, which has the lowest average confidence this week (${formatAverage(weakest.averageConfidence)} out of 5).`,
      evidence: [
        `Logged this week: ${formatDuration(progress.loggedMinutes)} of ${formatDuration(progress.goalMinutes)}`,
        `Remaining: ${formatDuration(progress.remainingMinutes)}`,
        `${weakest.subject}: average confidence ${formatAverage(weakest.averageConfidence)}, last studied ${formatDisplayDate(weakest.lastStudiedDate)}`,
      ],
      action: { kind: "open_alerts" },
    });
  }

  return cards.slice(0, MAX_INSIGHT_CARDS);
}

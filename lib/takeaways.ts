// Analytics "Takeaways" strip. Source: owner redesign brief, section 2a.
// At most 3 short, rule-based sentences built from the student's own records. No AI, no randomness.
// It calls the existing selectors (weakestSubject, inactiveSubjects, weeklyProgress, subjectStats) and does not
// change how they work. Wording is calm, in sentence case, and names subjects in Title Case.

import {
  DEFAULT_ANALYTICS_WINDOW_DAYS,
  HIGH_CONFIDENCE_MIN,
  LOW_CONFIDENCE_MAX,
  formatAverage,
  subjectStats,
} from "./analytics";
import { isValidDateKey } from "./date";
import type { InsightCard } from "./insights";
import { NEW_SESSION_LABEL } from "./labels";
import { makeSubjectKey } from "./schemas";
import { inactiveSubjects, weakestSubject, weeklyProgress } from "./selectors";
import { normaliseSubjectDisplay } from "./subject-color";
import type { StudySprintState } from "./types";

export const MAX_TAKEAWAYS = 3;
/** "This month" means the last 30 days, the same window as Analytics. */
export const TAKEAWAY_MONTH_DAYS = DEFAULT_ANALYTICS_WINDOW_DAYS;
/** A subject with this many sessions or fewer this month counts as "few". */
export const TAKEAWAY_FEW_SESSIONS_MAX = 2;
/** A subject with at least this many minutes this week counts as "a lot of time" (2 hours). */
export const TAKEAWAY_LOTS_OF_TIME_MINUTES = 120;

export type TakeawayActionKind = "log-session" | "revise";

export interface TakeawayAction {
  kind: TakeawayActionKind;
  subjectKey?: string;
  label: string;
}

export interface Takeaway {
  id: string; // stable for the same condition, for example "days-since:history"
  text: string;
  /** Only on items that need one. A positive note (the goal reached) has none. */
  action?: TakeawayAction;
}

export type TakeawayState = Pick<StudySprintState, "sessions" | "weeklyGoalMinutes">;

const LOG_LABEL = NEW_SESSION_LABEL;
const REVISE_LABEL = "Revise";

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

// 265 -> "4 h 25 min", 120 -> "2 h", 45 -> "45 min". Fractions round to the nearest minute.
export function formatShortDuration(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Up to 3 takeaways, in this priority order, each only when the data supports it:
 * 1. Highest confidence this month but few sessions (needs 2 or more subjects, average at or above 3.5,
 *    2 sessions or fewer, and fewer sessions than the most studied subject).
 * 2. The weakest subject this week (lowest average confidence, as selected by weakestSubject) took
 *    2 hours or more while its average is 2.5 or lower.
 * 3. The subject with the most days since its last session (3 days or more, as inactiveSubjects decides).
 * 4. The weekly goal: how far short, or reached.
 * A subject appears in at most one takeaway. No saved sessions gives [].
 */
export function buildTakeaways(state: TakeawayState, today: string): Takeaway[] {
  if (!isValidDateKey(today) || state.sessions.length === 0) return [];

  const result: Takeaway[] = [];
  const usedSubjects = new Set<string>();

  // 1. Highest confidence, few sessions this month.
  const monthly = subjectStats(state.sessions, today, TAKEAWAY_MONTH_DAYS);
  if (monthly.length >= 2) {
    const top = [...monthly].sort(
      (a, b) => b.averageConfidence - a.averageConfidence || (a.subjectKey < b.subjectKey ? -1 : 1),
    )[0];
    const mostSessions = Math.max(...monthly.map((item) => item.sessions));
    if (
      top.averageConfidence >= HIGH_CONFIDENCE_MIN &&
      top.sessions <= TAKEAWAY_FEW_SESSIONS_MAX &&
      top.sessions < mostSessions
    ) {
      usedSubjects.add(top.subjectKey);
      result.push({
        id: `high-confidence:${top.subjectKey}`,
        text: `${normaliseSubjectDisplay(top.subject)} has your highest confidence but only ${plural(top.sessions, "session")} this month`,
        action: { kind: "log-session", subjectKey: top.subjectKey, label: LOG_LABEL },
      });
    }
  }

  // 2. Lowest confidence with a lot of time this week.
  const weakest = weakestSubject(state.sessions, today);
  if (weakest) {
    const subjectKey = makeSubjectKey(weakest.subject);
    if (
      weakest.averageConfidence <= LOW_CONFIDENCE_MAX &&
      weakest.minutes >= TAKEAWAY_LOTS_OF_TIME_MINUTES &&
      !usedSubjects.has(subjectKey)
    ) {
      usedSubjects.add(subjectKey);
      result.push({
        id: `low-confidence:${subjectKey}`,
        text: `${normaliseSubjectDisplay(weakest.subject)} took ${formatShortDuration(weakest.minutes)} this week but your confidence is ${formatAverage(weakest.averageConfidence)} of 5`,
        action: { kind: "revise", subjectKey, label: REVISE_LABEL },
      });
    }
  }

  // 3. The subject you have not studied for the longest.
  const longestGap = inactiveSubjects(state.sessions, today).find((item) => !usedSubjects.has(item.subjectKey));
  if (longestGap) {
    usedSubjects.add(longestGap.subjectKey);
    result.push({
      id: `days-since:${longestGap.subjectKey}`,
      text: `${normaliseSubjectDisplay(longestGap.subject)}: ${plural(longestGap.daysInactive, "day")} since your last session`,
      action: { kind: "revise", subjectKey: longestGap.subjectKey, label: REVISE_LABEL },
    });
  }

  // 4. Weekly goal.
  const progress = weeklyProgress(state, today);
  if (progress.goalMinutes > 0) {
    if (progress.loggedMinutes >= progress.goalMinutes) {
      result.push({
        id: "goal-met",
        text: `You reached your weekly goal with ${formatShortDuration(progress.loggedMinutes)} logged`,
      });
    } else {
      result.push({
        id: "goal-gap",
        text: `You are ${formatShortDuration(progress.remainingMinutes)} away from your weekly goal`,
        action: { kind: "log-session", label: LOG_LABEL },
      });
    }
  }

  return result.slice(0, MAX_TAKEAWAYS);
}

/**
 * Each finding shows once on Analytics: a takeaway about a subject an Insights card already names is
 * dropped, and so is the weekly-goal takeaway when Insights has its goal card.
 */
export function withoutInsightRepeats(takeaways: readonly Takeaway[], cards: readonly InsightCard[]): Takeaway[] {
  const subjects = new Set(cards.map((card) => card.action?.subjectKey).filter((key): key is string => Boolean(key)));
  const goalCard = cards.some((card) => card.kind === "goal_gap_shift");
  return takeaways.filter((item) => {
    if (item.id === "goal-met" || item.id === "goal-gap") return !goalCard;
    return !(item.action?.subjectKey && subjects.has(item.action.subjectKey));
  });
}

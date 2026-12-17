// F6 smart alerts. Source: PRD 8.6, TRD 6.4, CONFLICT_LOG Final Decision D2.
// Every alert is computed from stored data on each call: no stored flags, no dismissal state.
// No subject name or hour count appears in this file. Messages are templates filled with
// the real subject, the real day count and the real minutes.

import { LOW_CONFIDENCE_MAX, formatAverage } from "./analytics";
import { makeSubjectKey } from "./schemas";
import { inactiveSubjects, weakestSubject, weeklyProgress } from "./selectors";
import type { StudySprintState } from "./types";

export type AlertKind = "inactivity" | "goal_gap" | "goal_met" | "low_confidence";
export type AlertActionId = "log_session" | "fix_in_plan" | "ask_coach";

export interface AlertAction {
  id: AlertActionId;
  label: string;
  subjectKey?: string; // prefill for the entry form
}

export interface Alert {
  id: string; // stable for the same condition: "inactivity:<subjectKey>", "goal_gap", ...
  kind: AlertKind;
  message: string;
  subject?: string; // display name, for subject alerts
  subjectKey?: string;
  actions: AlertAction[];
}

export type AlertState = Pick<StudySprintState, "sessions" | "weeklyGoalMinutes">;

const LOG_SESSION_LABEL = "Log a session";

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

// 0 -> "0 minutes", 1 -> "1 minute", 60 -> "1 hour", 61 -> "1 hour 1 minute", 450 -> "7 hours 30 minutes".
// Fractions are rounded to the nearest minute; negative or non-finite input is shown as 0.
export function formatDuration(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return plural(rest, "minute");
  if (rest === 0) return plural(hours, "hour");
  return `${plural(hours, "hour")} ${plural(rest, "minute")}`;
}

// Order: inactivity (longest gap first), then the goal alert, then the low-confidence nudge.
export function computeAlerts(state: AlertState, today: string): Alert[] {
  const alerts: Alert[] = [];

  for (const item of inactiveSubjects(state.sessions, today)) {
    alerts.push({
      id: `inactivity:${item.subjectKey}`,
      kind: "inactivity",
      message: `You haven't studied ${item.subject} for ${item.daysInactive} days. Time to revise it!`,
      subject: item.subject,
      subjectKey: item.subjectKey,
      actions: [{ id: "log_session", label: LOG_SESSION_LABEL, subjectKey: item.subjectKey }],
    });
  }

  const progress = weeklyProgress(state, today);
  if (progress.goalMinutes > 0) {
    if (progress.loggedMinutes >= progress.goalMinutes) {
      alerts.push({
        id: "goal_met",
        kind: "goal_met",
        message: `Weekly goal reached. You logged ${formatDuration(progress.loggedMinutes)} against a goal of ${formatDuration(progress.goalMinutes)}.`,
        actions: [{ id: "log_session", label: LOG_SESSION_LABEL }], // D5: every card has one Log action
      });
    } else {
      alerts.push({
        id: "goal_gap",
        kind: "goal_gap",
        message: `You're ${formatDuration(progress.remainingMinutes)} short of this week's target.`,
        actions: [{ id: "log_session", label: LOG_SESSION_LABEL }],
      });
    }
  }

  const weakest = weakestSubject(state.sessions, today);
  if (weakest && weakest.averageConfidence <= LOW_CONFIDENCE_MAX) {
    const subjectKey = makeSubjectKey(weakest.subject);
    alerts.push({
      id: `low_confidence:${subjectKey}`,
      kind: "low_confidence",
      message: `${weakest.subject} has the lowest average confidence this week (${formatAverage(weakest.averageConfidence)} out of 5). A short revision session could help.`,
      subject: weakest.subject,
      subjectKey,
      actions: [{ id: "log_session", label: LOG_SESSION_LABEL, subjectKey }],
    });
  }

  return alerts;
}

// Phase 3 hook: adds the actions the extender returns to each alert. Returns a new array
// of new objects; the input alerts and their action lists are never changed.
export function extendAlertActions(
  alerts: readonly Alert[],
  extender: (alert: Alert) => readonly AlertAction[],
): Alert[] {
  return alerts.map((alert) => ({
    ...alert,
    actions: [...alert.actions, ...extender(alert)].map((action) => ({ ...action })),
  }));
}

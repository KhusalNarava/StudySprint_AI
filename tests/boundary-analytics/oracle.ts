// Independent expectations for alerts, the matrix, freshness and trajectory.
// Rules: PRD 8.5, 8.6, 9; TRD 6.2-6.8; SPEC 6.2; CONFLICT_LOG D2 and rows 14-15.
// Dates are counted with UTC day numbers, not the product date helpers.

import { normaliseSubjectDisplay } from "../../lib/subject-color";
import type { Confidence, StudySession } from "../../lib/types";

export const TODAY = "2026-12-18";

export interface AlertView {
  kind: string;
  message: string;
  subject?: string;
  subjectKey?: string;
  actionIds: string[];
}

export interface MatrixView {
  subjectKey: string;
  quadrant: string;
  reason: string;
  minutes: number;
  sessions: number;
  averageConfidence: number;
}

export interface FreshView {
  subjectKey: string;
  subject: string;
  freshness: number;
  daysSince: number;
  latestEffectiveConfidence: number;
}

export interface TrajectoryView {
  subjectKey: string;
  status: string;
  sessionsHave: number;
  sessionsNeeded?: number;
  recentAverage?: number;
  previousAverage?: number;
  delta?: number;
  direction?: string;
}

export function shiftDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day) + days * 86_400_000;
  const date = new Date(utc);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dayGap(from: string, to: string): number {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

export function datesInWindow(today: string, days: number): Set<string> {
  const dates = new Set<string>();
  for (let ago = 0; ago < days; ago += 1) dates.add(shiftDays(today, -ago));
  return dates;
}

export function durationText(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const unit = (count: number, name: string) => `${count} ${name}${count === 1 ? "" : "s"}`;
  if (hours === 0) return unit(rest, "minute");
  if (rest === 0) return unit(hours, "hour");
  return `${unit(hours, "hour")} ${unit(rest, "minute")}`;
}

export function effectiveOf(session: StudySession): number {
  return session.verifiedConfidence ?? session.selfReportedConfidence;
}

export function makeSession(
  partial: Partial<StudySession> & { subject: string; date: string },
): StudySession {
  const createdAt = partial.createdAt ?? 1;
  const subject = partial.subject;
  return {
    id: partial.id ?? `id-${createdAt}-${subject}`,
    date: partial.date,
    subject,
    subjectKey: partial.subjectKey ?? subject.trim().replace(/\s+/g, " ").toLowerCase(),
    topic: partial.topic ?? "",
    minutes: partial.minutes ?? 30,
    selfReportedConfidence: partial.selfReportedConfidence ?? 3,
    ...(partial.verifiedConfidence !== undefined ? { verifiedConfidence: partial.verifiedConfidence } : {}),
    createdAt,
    updatedAt: partial.updatedAt ?? createdAt,
  };
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function group(sessions: readonly StudySession[]): Map<string, StudySession[]> {
  const map = new Map<string, StudySession[]>();
  for (const session of sessions) {
    const list = map.get(session.subjectKey);
    if (list) list.push(session);
    else map.set(session.subjectKey, [session]);
  }
  return map;
}

function byRecency(a: StudySession, b: StudySession): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function latestOf(list: readonly StudySession[]): StudySession {
  return [...list].sort(byRecency).at(-1) as StudySession;
}

function firstSpelling(list: readonly StudySession[]): string {
  return [...list].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))[0]?.subject ?? "";
}

function containsPhrase(message: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![0-9])${escaped}(?![0-9])`).test(message);
}

function numbersNear(message: string, value: number, epsilon: number): boolean {
  const found = message.match(/\d+(?:\.\d+)?/g) ?? [];
  return found.some((token) => Math.abs(Number(token) - value) <= epsilon);
}

interface WeakRow {
  subjectKey: string;
  subject: string;
  minutes: number;
  average: number;
  lastDate: string;
}

function weakestRows(sessions: readonly StudySession[], today: string): WeakRow[] {
  const allowed = datesInWindow(today, 7);
  const rows: WeakRow[] = [];
  for (const [subjectKey, list] of group(sessions.filter((session) => allowed.has(session.date)))) {
    const minutes = list.reduce((sum, session) => sum + session.minutes, 0);
    const average = list.reduce((sum, session) => sum + effectiveOf(session), 0) / list.length;
    rows.push({
      subjectKey,
      subject: firstSpelling(list),
      minutes,
      average,
      lastDate: latestOf(list).date,
    });
  }
  rows.sort((a, b) => a.average - b.average || a.minutes - b.minutes || (a.lastDate < b.lastDate ? -1 : 1));
  if (rows.length === 0) return [];
  const top = rows[0];
  return rows.filter(
    (row) =>
      Math.abs(row.average - top.average) < 1e-9 &&
      row.minutes === top.minutes &&
      row.lastDate === top.lastDate,
  );
}

export function loggedMinutes(sessions: readonly StudySession[], today: string): number {
  const allowed = datesInWindow(today, 7);
  return sessions.reduce((sum, session) => (allowed.has(session.date) ? sum + session.minutes : sum), 0);
}

export function alertDiffs(
  actual: readonly AlertView[],
  sessions: readonly StudySession[],
  goal: number,
  today: string,
): string[] {
  const errors: string[] = [];
  const expectedKeys = new Map<string, { subject: string; days: number }>();
  for (const [subjectKey, list] of group(sessions)) {
    const days = dayGap(latestOf(list).date, today);
    // Alerts show the subject in Title Case (fix pass brief: Title Case everywhere).
    if (days >= 3) expectedKeys.set(subjectKey, { subject: normaliseSubjectDisplay(firstSpelling(list)), days });
  }
  const inactivity = actual.filter((alert) => alert.kind === "inactivity");
  if (inactivity.length !== expectedKeys.size) {
    errors.push(`inactivity count ${inactivity.length} != ${expectedKeys.size}`);
  }
  for (const [subjectKey, expected] of expectedKeys) {
    const alert = inactivity.find((item) => item.subjectKey === subjectKey);
    if (!alert) {
      errors.push(`missing inactivity ${subjectKey}`);
      continue;
    }
    if (!alert.message.includes(expected.subject)) errors.push(`inactivity ${subjectKey} omits name`);
    if (!containsPhrase(alert.message, `${expected.days} day`)) {
      errors.push(`inactivity ${subjectKey} omits ${expected.days} days`);
    }
    if (alert.subject !== undefined && alert.subject !== expected.subject) {
      errors.push(`inactivity ${subjectKey} display ${alert.subject} != ${expected.subject}`);
    }
  }
  for (const alert of inactivity) {
    if (!expectedKeys.has(alert.subjectKey ?? "")) errors.push(`extra inactivity ${alert.subjectKey}`);
  }

  const logged = loggedMinutes(sessions, today);
  const goalAlerts = actual.filter((alert) => alert.kind === "goal_gap" || alert.kind === "goal_met");
  if (goalAlerts.length !== 1) errors.push(`goal alerts ${goalAlerts.length}`);
  const goalAlert = goalAlerts[0];
  if (goal > 0 && goalAlert) {
    if (logged >= goal) {
      if (goalAlert.kind !== "goal_met") errors.push(`expected goal_met, got ${goalAlert.kind}`);
      if (!containsPhrase(goalAlert.message, durationText(logged))) {
        errors.push(`goal_met omits logged ${durationText(logged)}`);
      }
    } else {
      const remaining = goal - logged;
      if (goalAlert.kind !== "goal_gap") errors.push(`expected goal_gap, got ${goalAlert.kind}`);
      if (!containsPhrase(goalAlert.message, durationText(remaining))) {
        errors.push(`goal_gap omits remaining ${durationText(remaining)} in "${goalAlert.message}"`);
      }
    }
  }

  const lowAlerts = actual.filter((alert) => alert.kind === "low_confidence");
  const weakest = weakestRows(sessions, today);
  const low = weakest.filter((row) => row.average <= 2.5 + 1e-9);
  if (low.length === 0) {
    if (lowAlerts.length !== 0) errors.push(`unexpected low confidence ${lowAlerts.length}`);
  } else if (lowAlerts.length !== 1) {
    errors.push(`low confidence count ${lowAlerts.length}`);
  } else if (!low.some((row) => row.subjectKey === lowAlerts[0]?.subjectKey)) {
    errors.push(`low confidence ${lowAlerts[0]?.subjectKey} not in weakest tie`);
  } else {
    const match = low.find((row) => row.subjectKey === lowAlerts[0]?.subjectKey);
    if (match && !lowAlerts[0]?.message.includes(match.subject)) errors.push("low confidence omits name");
    if (match && !numbersNear(lowAlerts[0]?.message ?? "", match.average, 0.021)) {
      errors.push(`low confidence omits average ${match.average}`);
    }
  }

  const known = new Set(["inactivity", "goal_gap", "goal_met", "low_confidence"]);
  for (const alert of actual) {
    if (!known.has(alert.kind)) errors.push(`unknown kind ${alert.kind}`);
    for (const actionId of alert.actionIds) {
      if (actionId !== "log_session") errors.push(`phase 1 action ${actionId} on ${alert.kind}`);
    }
  }
  return errors;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function matrixDiffs(
  medianMinutes: number,
  subjects: readonly MatrixView[],
  sessions: readonly StudySession[],
  today: string,
  days: number,
): string[] {
  const errors: string[] = [];
  const inWindow = sessions.filter((session) => datesInWindow(today, days).has(session.date));
  const stats = [...group(inWindow).entries()].map(([subjectKey, list]) => {
    const minutes = list.reduce((sum, session) => sum + session.minutes, 0);
    const average = list.reduce((sum, session) => sum + effectiveOf(session), 0) / list.length;
    return { subjectKey, subject: firstSpelling(list), minutes, sessions: list.length, average };
  });
  const median = medianOf(stats.map((row) => row.minutes));
  if (Math.abs(medianMinutes - median) > 1e-9) errors.push(`median ${medianMinutes} != ${median}`);
  const qualified = stats.filter((row) => row.sessions >= 2);
  const open = qualified.length < 2;
  if (subjects.length !== stats.length) errors.push(`matrix subjects ${subjects.length} != ${stats.length}`);
  for (const row of stats) {
    const actual = subjects.find((item) => item.subjectKey === row.subjectKey);
    if (!actual) {
      errors.push(`missing matrix row ${row.subjectKey}`);
      continue;
    }
    if (actual.minutes !== row.minutes) errors.push(`${row.subjectKey} minutes ${actual.minutes} != ${row.minutes}`);
    if (actual.sessions !== row.sessions) errors.push(`${row.subjectKey} sessions ${actual.sessions} != ${row.sessions}`);
    if (Math.abs(actual.averageConfidence - row.average) > 1e-9) {
      errors.push(`${row.subjectKey} average ${actual.averageConfidence} != ${row.average}`);
    }
    let quadrant = "developing";
    let reason = "not_enough_data";
    if (!open && row.sessions >= 2) {
      const low = row.average <= 2.5 + 1e-9;
      const high = row.average >= 3.5 - 1e-9;
      const highEffort = row.minutes >= median - 1e-9;
      if (!low && !high) {
        quadrant = "developing";
        reason = "middle_confidence";
      } else if (low && highEffort) {
        quadrant = "effort_trap";
        reason = "high_effort_low_confidence";
      } else if (low) {
        quadrant = "neglected_risk";
        reason = "low_effort_low_confidence";
      } else if (highEffort) {
        quadrant = "stronghold";
        reason = "high_effort_high_confidence";
      } else {
        quadrant = "high_efficiency";
        reason = "low_effort_high_confidence";
      }
    }
    if (actual.quadrant !== quadrant || actual.reason !== reason) {
      errors.push(`${row.subjectKey} ${actual.quadrant}/${actual.reason} != ${quadrant}/${reason}`);
    }
  }
  return errors;
}

export function freshnessNumber(days: number, confidence: number): number {
  const halfLife = 2 + 2 * confidence;
  const raw = Math.round(100 * Math.pow(0.5, days / halfLife));
  return Math.min(100, Math.max(0, raw));
}

export function freshDiffs(
  actual: readonly FreshView[],
  sessions: readonly StudySession[],
  today: string,
): string[] {
  const errors: string[] = [];
  const expected = [...group(sessions).entries()].map(([subjectKey, list]) => {
    const latest = latestOf(list);
    const confidence = effectiveOf(latest);
    const days = Math.max(0, dayGap(latest.date, today));
    return {
      subjectKey,
      subject: firstSpelling(list),
      freshness: freshnessNumber(days, confidence),
      daysSince: days,
      latestEffectiveConfidence: confidence,
    };
  });
  if (actual.length !== expected.length) errors.push(`freshness count ${actual.length} != ${expected.length}`);
  for (const row of expected) {
    const found = actual.find((item) => item.subjectKey === row.subjectKey);
    if (!found) {
      errors.push(`missing freshness ${row.subjectKey}`);
      continue;
    }
    if (found.freshness !== row.freshness) errors.push(`${row.subjectKey} freshness ${found.freshness} != ${row.freshness}`);
    if (found.daysSince !== row.daysSince) errors.push(`${row.subjectKey} days ${found.daysSince} != ${row.daysSince}`);
    if (found.latestEffectiveConfidence !== row.latestEffectiveConfidence) {
      errors.push(`${row.subjectKey} confidence ${found.latestEffectiveConfidence} != ${row.latestEffectiveConfidence}`);
    }
    if (!Number.isFinite(found.freshness) || found.freshness < 0 || found.freshness > 100) {
      errors.push(`${row.subjectKey} freshness out of range ${found.freshness}`);
    }
    if (found.subject !== row.subject) errors.push(`${row.subjectKey} name ${found.subject} != ${row.subject}`);
  }
  return errors;
}

function directionOf(delta: number): "improving" | "flat" | "declining" {
  if (delta >= 0.25) return "improving";
  if (delta <= -0.25) return "declining";
  return "flat";
}

export function trajectoryDiffs(
  actual: readonly TrajectoryView[],
  sessions: readonly StudySession[],
  today: string,
  days: number,
): string[] {
  const errors: string[] = [];
  const inWindow = sessions.filter((session) => datesInWindow(today, days).has(session.date));
  const expected = [...group(inWindow).entries()].map(([subjectKey, list]) => {
    const ordered = [...list].sort(byRecency);
    if (ordered.length < 6) {
      return { subjectKey, status: "building_baseline", sessionsHave: ordered.length, sessionsNeeded: 6 };
    }
    const recent = ordered.slice(-3);
    const previous = ordered.slice(-6, -3);
    const recentAverage = recent.reduce((sum, session) => sum + effectiveOf(session), 0) / 3;
    const previousAverage = previous.reduce((sum, session) => sum + effectiveOf(session), 0) / 3;
    const delta = recentAverage - previousAverage;
    return {
      subjectKey,
      status: "ready",
      sessionsHave: ordered.length,
      recentAverage,
      previousAverage,
      delta,
      direction: directionOf(delta),
    };
  });
  if (actual.length !== expected.length) errors.push(`trajectory count ${actual.length} != ${expected.length}`);
  for (const row of expected) {
    const found = actual.find((item) => item.subjectKey === row.subjectKey);
    if (!found) {
      errors.push(`missing trajectory ${row.subjectKey}`);
      continue;
    }
    if (found.status !== row.status) errors.push(`${row.subjectKey} status ${found.status} != ${row.status}`);
    if (found.sessionsHave !== row.sessionsHave) {
      errors.push(`${row.subjectKey} have ${found.sessionsHave} != ${row.sessionsHave}`);
    }
    if (row.status === "building_baseline" && found.sessionsNeeded !== 6) {
      errors.push(`${row.subjectKey} needed ${found.sessionsNeeded}`);
    }
    if (row.status === "ready") {
      if (Math.abs((found.delta ?? NaN) - (row.delta ?? NaN)) > 1e-6) {
        errors.push(`${row.subjectKey} delta ${found.delta} != ${row.delta}`);
      }
      if (found.direction !== row.direction) {
        errors.push(`${row.subjectKey} direction ${found.direction} != ${row.direction}`);
      }
    }
  }
  return errors;
}

export function asConfidence(value: number): Confidence {
  return value as Confidence;
}

// Chart data for the Workspace "Study time per subject" card. Source: owner redesign brief, section 3.
// Pure functions on the sessions list. "Today" is always a parameter. The last 7 days are today plus
// the 6 days before it, the same rule as the rest of the app (getRollingSevenDayStart in date.ts).

import { addLocalDays, getRollingSevenDayStart, isValidDateKey, parseLocalDate } from "./date";
import { getBrowserStorage } from "./storage";
import type { SaveResult, StorageLike } from "./storage";
import { normaliseSubjectDisplay, sessionSubjectColors, subjectColorVar } from "./subject-color";
import type { StudySession } from "./types";

// ---------------------------------------------------------------- subject shares

/** Inclusive date keys, "YYYY-MM-DD". */
export interface ChartWindow {
  start: string;
  end: string;
}

export interface SubjectShare {
  subjectKey: string;
  subject: string; // Title Case display name
  minutes: number;
  percent: number; // whole number 0..100, see subjectShares
  color: string; // "var(--subject-N)"
}

/** Today and the 6 days before it. Throws RangeError for an invalid key (like addLocalDays). */
export function lastSevenDaysWindow(today: string): ChartWindow {
  return { start: getRollingSevenDayStart(today), end: today };
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Minutes and share per subject for sessions dated inside the window, largest first (ties: subject key).
 * Percent uses the largest remainder method: each share is rounded down, then the leftover points go to
 * the subjects with the largest fractions (ties: more minutes, then subject key). So the percents of a
 * non-empty result always add up to exactly 100, and a subject never differs from its true share by 1 point or more.
 * An empty or invalid window, or no minutes, gives [].
 */
export function subjectShares(sessions: readonly StudySession[], window: ChartWindow): SubjectShare[] {
  if (!isValidDateKey(window.start) || !isValidDateKey(window.end) || window.start > window.end) return [];

  const totals = new Map<string, { minutes: number; first: StudySession }>();
  for (const session of sessions) {
    if (session.date < window.start || session.date > window.end) continue;
    const current = totals.get(session.subjectKey);
    if (!current) {
      totals.set(session.subjectKey, { minutes: session.minutes, first: session });
      continue;
    }
    current.minutes += session.minutes;
    if (session.createdAt < current.first.createdAt) current.first = session;
  }

  const rows = [...totals.entries()]
    .map(([subjectKey, value]) => ({ subjectKey, minutes: value.minutes, first: value.first }))
    .filter((row) => row.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || compareText(a.subjectKey, b.subjectKey));
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);
  if (total <= 0) return [];

  const exact = rows.map((row) => (row.minutes / total) * 100);
  const percents = exact.map((value) => Math.floor(value));
  let leftover = 100 - percents.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort(
      (a, b) =>
        b.fraction - a.fraction ||
        rows[b.index].minutes - rows[a.index].minutes ||
        compareText(rows[a.index].subjectKey, rows[b.index].subjectKey),
    );
  for (const { index } of byRemainder) {
    if (leftover <= 0) break;
    percents[index] += 1;
    leftover -= 1;
  }

  // Colours come from every subject in the list, not only this window, so a subject keeps its colour on every screen.
  const colors = sessionSubjectColors(sessions);
  return rows.map((row, index) => ({
    subjectKey: row.subjectKey,
    subject: normaliseSubjectDisplay(row.first.subject),
    minutes: row.minutes,
    percent: percents[index],
    color: subjectColorVar(row.subjectKey, colors),
  }));
}

// ---------------------------------------------------------------- daily minutes

export interface DailyPoint {
  date: string; // "YYYY-MM-DD"
  label: string; // short English weekday, "Mon" to "Sun"
  minutes: number;
  /** Minutes per subject on that day, keyed by subjectKey (only subjects with time). */
  bySubject: Record<string, number>;
}

// Fixed English labels keep the result the same on every machine.
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Exactly 7 points, oldest first, the last one is today. Days with no session are 0.
 * Future and older dates are ignored. An invalid `today` gives [].
 */
export function dailyMinutesLast7(sessions: readonly StudySession[], today: string): DailyPoint[] {
  if (!isValidDateKey(today)) return [];
  const minutesByDay = new Map<string, number>();
  const subjectsByDay = new Map<string, Record<string, number>>();
  for (const session of sessions) {
    minutesByDay.set(session.date, (minutesByDay.get(session.date) ?? 0) + session.minutes);
    const day = subjectsByDay.get(session.date) ?? {};
    day[session.subjectKey] = (day[session.subjectKey] ?? 0) + session.minutes;
    subjectsByDay.set(session.date, day);
  }
  const points: DailyPoint[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addLocalDays(today, offset);
    const weekday = parseLocalDate(date)?.getDay() ?? 0;
    points.push({ date, label: WEEKDAY_LABELS[weekday], minutes: minutesByDay.get(date) ?? 0, bySubject: subjectsByDay.get(date) ?? {} });
  }
  return points;
}

// ---------------------------------------------------------------- sparkline

export interface Sparkline {
  points: string; // value for an SVG polyline "points" attribute: "x,y x,y ..."
  max: number; // largest value, 0 when there is no value above 0
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Normalised polyline for a width x height box. x spreads evenly from 0 to width (one value sits in the middle),
 * y runs from height (value 0) up to 0 (the max). A bad value (negative, NaN, Infinity) counts as 0.
 * All zeros gives a flat line along the bottom. No values, or a box with no size, gives an empty string.
 */
export function sparklinePoints(values: readonly number[], width: number, height: number): Sparkline {
  const clean = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const max = clean.reduce((best, value) => Math.max(best, value), 0);
  if (clean.length === 0 || !(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return { points: "", max };
  }
  const points = clean
    .map((value, index) => {
      const x = clean.length === 1 ? width / 2 : (index / (clean.length - 1)) * width;
      const y = max === 0 ? height : height - (value / max) * height;
      return `${round2(x)},${round2(y)}`;
    })
    .join(" ");
  return { points, max };
}

// ---------------------------------------------------------------- chart mode

export type ChartMode = "bars" | "donut" | "trend";

export const CHART_MODES: readonly ChartMode[] = ["bars", "donut", "trend"];
export const DEFAULT_CHART_MODE: ChartMode = "bars";
export const CHART_MODE_STORAGE_KEY = "studysprint_chart_mode_v1";

/** Any unknown input gives "bars". Only the three exact names pass. */
export function parseChartMode(raw: unknown): ChartMode {
  return typeof raw === "string" && (CHART_MODES as readonly string[]).includes(raw)
    ? (raw as ChartMode)
    : DEFAULT_CHART_MODE;
}

export function loadChartMode(storage?: StorageLike): ChartMode {
  const store = storage ?? getBrowserStorage();
  if (!store) return DEFAULT_CHART_MODE;
  try {
    return parseChartMode(store.getItem(CHART_MODE_STORAGE_KEY));
  } catch {
    return DEFAULT_CHART_MODE;
  }
}

/** Writes only its own key. A value that is not a chart mode is refused and nothing is written. */
export function saveChartMode(mode: ChartMode, storage?: StorageLike): SaveResult {
  if (!(CHART_MODES as readonly string[]).includes(mode)) return { ok: false, reason: "unknown" };
  const store = storage ?? getBrowserStorage();
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.setItem(CHART_MODE_STORAGE_KEY, mode);
    return { ok: true };
  } catch (error) {
    const name = typeof error === "object" && error !== null ? (error as { name?: unknown }).name : undefined;
    return { ok: false, reason: name === "QuotaExceededError" ? "quota" : "unknown" };
  }
}

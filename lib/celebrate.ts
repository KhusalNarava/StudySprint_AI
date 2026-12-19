// When to celebrate. Source: owner redesign brief, section 6.
// shouldCelebrate is pure. The markers that make each day and each week celebrate at most once live in
// their OWN localStorage key, never in the main saved state, so old saved data loads unchanged.
// Only a brand new session saved with today's date can celebrate. Edits, deletes, Undo, sample data and
// page loads never do, and neither does a backdated entry.

import { addLocalDays, isValidDateKey, parseLocalDate } from "./date";
import { parseDailyGoal } from "./consistency";
import { getBrowserStorage } from "./storage";
import type { StorageLike } from "./storage";

export const CELEBRATED_STORAGE_KEY = "studysprint_celebrated_v1";
// The newest markers are kept. A year of days and a year of weeks is far more than a celebration needs.
export const MAX_DAY_MARKERS = 400;
export const MAX_WEEK_MARKERS = 60;

export type CelebrationSource = "new-session" | "edit" | "delete" | "undo" | "sample" | "load";

export interface CelebrationTotals {
  subjectsToday: number; // different subjects with a session dated today
  weekMinutes: number; // minutes in the rolling last 7 days (the weekly goal's own number)
}

export interface CelebrationGoals {
  dailySubjects: number; // 1 to 5
  weeklyMinutes: number; // the weekly goal in minutes
}

export interface CelebrationMarkers {
  days: string[]; // local day keys already celebrated
  weeks: string[]; // week keys (see weekKey) already celebrated
}

export interface CelebrationContext {
  today: string; // local day key
  sessionDate: string; // the date of the session that was just saved
}

export interface Celebration {
  daily: boolean;
  weekly: boolean;
}

// The Monday of the local calendar week that holds `dateKey`. One celebration per week uses this as its key.
// Returns "" for an invalid date.
export function weekKey(dateKey: string): string {
  const date = parseLocalDate(dateKey);
  if (!date) return "";
  const sinceMonday = (date.getDay() + 6) % 7;
  return addLocalDays(dateKey, -sinceMonday);
}

function crossed(before: number, after: number, goal: number): boolean {
  return Number.isFinite(before) && Number.isFinite(after) && before < goal && after >= goal;
}

const NOTHING: Celebration = { daily: false, weekly: false };

// `ctx.today` and `ctx.sessionDate` are required: a backdated entry can raise the rolling weekly total
// across the goal, and only the saved date tells it apart from a real session today.
export function shouldCelebrate(
  prevTotals: CelebrationTotals,
  nextTotals: CelebrationTotals,
  goals: CelebrationGoals,
  markers: CelebrationMarkers,
  source: CelebrationSource,
  ctx: CelebrationContext,
): Celebration {
  if (source !== "new-session") return NOTHING;
  if (!isValidDateKey(ctx.today) || ctx.sessionDate !== ctx.today) return NOTHING;

  const dayDone = markers.days.includes(ctx.today);
  const weekDone = markers.weeks.includes(weekKey(ctx.today));
  const weeklyGoal = Number.isFinite(goals.weeklyMinutes) && goals.weeklyMinutes > 0 ? goals.weeklyMinutes : Infinity;
  return {
    daily: !dayDone && crossed(prevTotals.subjectsToday, nextTotals.subjectsToday, parseDailyGoal(goals.dailySubjects)),
    weekly: !weekDone && crossed(prevTotals.weekMinutes, nextTotals.weekMinutes, weeklyGoal),
  };
}

// ---------------------------------------------------------------- markers

function keepKeys(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string" && isValidDateKey(item)) seen.add(item);
  }
  return [...seen].slice(-max);
}

// Safe read of the saved text. Anything unreadable gives empty markers.
export function parseMarkers(raw: unknown): CelebrationMarkers {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return { days: [], weeks: [] };
    }
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { days: [], weeks: [] };
  const record = value as { days?: unknown; weeks?: unknown };
  return { days: keepKeys(record.days, MAX_DAY_MARKERS), weeks: keepKeys(record.weeks, MAX_WEEK_MARKERS) };
}

export function loadMarkers(storage?: StorageLike): CelebrationMarkers {
  const store = storage ?? getBrowserStorage();
  if (!store) return { days: [], weeks: [] };
  try {
    return parseMarkers(store.getItem(CELEBRATED_STORAGE_KEY));
  } catch {
    return { days: [], weeks: [] };
  }
}

// Best effort: a full or blocked store only means a celebration may repeat after a reload.
function saveMarkers(markers: CelebrationMarkers, storage?: StorageLike): void {
  const store = storage ?? getBrowserStorage();
  if (!store) return;
  try {
    store.setItem(CELEBRATED_STORAGE_KEY, JSON.stringify(markers));
  } catch {
    // Ignored on purpose.
  }
}

// Each returns the markers as saved. An invalid key changes nothing.
export function markDay(dayKey: string, storage?: StorageLike): CelebrationMarkers {
  const current = loadMarkers(storage);
  if (!isValidDateKey(dayKey) || current.days.includes(dayKey)) return current;
  const next = { ...current, days: keepKeys([...current.days, dayKey], MAX_DAY_MARKERS) };
  saveMarkers(next, storage);
  return next;
}

export function markWeek(week: string, storage?: StorageLike): CelebrationMarkers {
  const current = loadMarkers(storage);
  if (!isValidDateKey(week) || current.weeks.includes(week)) return current;
  const next = { ...current, weeks: keepKeys([...current.weeks, week], MAX_WEEK_MARKERS) };
  saveMarkers(next, storage);
  return next;
}

// Undo of the session that triggered a celebration: clears the marker of its day and of its week, so the
// same goal can celebrate again when the student saves it again. Pass `only` with what that save actually
// celebrated (the result of shouldCelebrate) to keep a marker that an earlier session set.
export function clearMarkerForSession(
  sessionDate: string,
  only: Partial<Celebration> = { daily: true, weekly: true },
  storage?: StorageLike,
): CelebrationMarkers {
  const current = loadMarkers(storage);
  if (!isValidDateKey(sessionDate)) return current;
  const week = weekKey(sessionDate);
  const next = {
    days: only.daily ? current.days.filter((day) => day !== sessionDate) : current.days,
    weeks: only.weekly ? current.weeks.filter((item) => item !== week) : current.weeks,
  };
  if (next.days.length !== current.days.length || next.weeks.length !== current.weeks.length) {
    saveMarkers(next, storage);
  }
  return next;
}

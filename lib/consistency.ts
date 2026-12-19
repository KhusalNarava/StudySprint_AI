// Daily consistency goal and streak. Source: owner redesign brief, section 6.
// Everything here is derived from the saved sessions, so nothing is added to the main saved state.
// Only the chosen goal number is kept, in its own localStorage key. It never touches the weekly goal,
// the 3-day inactivity alerts or the weakest subject.
// A session counts for a day only when its date is exactly that local day. "Today" is always a parameter.

import { MIN_DATE_KEY, addLocalDays, isValidDateKey } from "./date";
import { getBrowserStorage } from "./storage";
import type { SaveResult, StorageLike } from "./storage";
import type { StudySession } from "./types";

export const DAILY_GOAL_STORAGE_KEY = "studysprint_daily_goal_v1";
export const DEFAULT_DAILY_GOAL = 1;
export const MIN_DAILY_GOAL = 1;
export const MAX_DAILY_GOAL = 5;

function isValidGoal(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_DAILY_GOAL && value <= MAX_DAILY_GOAL;
}

// Any value to a usable goal: a whole number from 1 to 5, else the default of 1.
// Accepts a number or the text read from storage ("3", " 3 "). "3.5", "0", "9", "abc", null all give 1.
export function parseDailyGoal(raw: unknown): number {
  if (typeof raw === "string") {
    const text = raw.trim();
    return /^\d{1,2}$/.test(text) && isValidGoal(Number(text)) ? Number(text) : DEFAULT_DAILY_GOAL;
  }
  return isValidGoal(raw) ? raw : DEFAULT_DAILY_GOAL;
}

export function loadDailyGoal(storage?: StorageLike): number {
  const store = storage ?? getBrowserStorage();
  if (!store) return DEFAULT_DAILY_GOAL;
  try {
    return parseDailyGoal(store.getItem(DAILY_GOAL_STORAGE_KEY));
  } catch {
    return DEFAULT_DAILY_GOAL;
  }
}

// A goal outside 1 to 5 is refused and nothing is written (reason "unknown").
export function saveDailyGoal(goal: number, storage?: StorageLike): SaveResult {
  if (!isValidGoal(goal)) return { ok: false, reason: "unknown" };
  const store = storage ?? getBrowserStorage();
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.setItem(DAILY_GOAL_STORAGE_KEY, String(goal));
    return { ok: true };
  } catch (error) {
    const name = typeof error === "object" && error !== null ? (error as { name?: unknown }).name : undefined;
    return { ok: false, reason: name === "QuotaExceededError" ? "quota" : "unknown" };
  }
}

// How many different subjects have a session dated exactly `today`. Backdated and future dates do not count.
export function subjectsStudiedToday(sessions: readonly StudySession[], today: string): number {
  if (!isValidDateKey(today)) return 0;
  const keys = new Set<string>();
  for (const session of sessions) {
    if (session.date === today) keys.add(session.subjectKey);
  }
  return keys.size;
}

// True when `count` reaches the goal. A bad goal counts as the default of 1.
export function dailyGoalMet(count: number, goal: number): boolean {
  return Number.isFinite(count) && count >= parseDailyGoal(goal);
}

// Consecutive local days, ending today, on which the daily goal was met.
// While today is not met yet the streak is kept alive: it ends yesterday, so it only drops to 0
// after a whole day is missed. Days after `today` never count.
export function currentStreak(sessions: readonly StudySession[], today: string, goal: number): number {
  // No session can exist before MIN_DATE_KEY, and addLocalDays must stay inside the supported years.
  if (!isValidDateKey(today) || today < MIN_DATE_KEY) return 0;
  const needed = parseDailyGoal(goal);
  const subjectsByDay = new Map<string, Set<string>>();
  for (const session of sessions) {
    if (session.date > today) continue;
    const set = subjectsByDay.get(session.date);
    if (set) set.add(session.subjectKey);
    else subjectsByDay.set(session.date, new Set([session.subjectKey]));
  }
  const met = (day: string) => (subjectsByDay.get(day)?.size ?? 0) >= needed;

  let day = met(today) ? today : addLocalDays(today, -1);
  let streak = 0;
  // Never longer than the number of days that have any session, so this loop is bounded.
  while (streak < subjectsByDay.size && met(day)) {
    streak += 1;
    day = addLocalDays(day, -1);
  }
  return streak;
}

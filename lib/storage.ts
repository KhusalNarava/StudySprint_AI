// Versioned localStorage persistence. Source: docs/TRD.md section 4.4 and 4.5.
// All reads and writes of the app's stored state go through this file.
// Nothing here throws: bad or missing data gives a safe state, failed writes give a reason.

import { todayLocalKey } from "./date";
import { STORAGE_SCHEMA_VERSION, parseStoredState } from "./schemas";
import { TIMER_STORAGE_KEY } from "./timer";
import type { StudySprintState } from "./types";

export const STORAGE_KEY = "studysprint_state_v1";
export const RECOVERY_KEY = "studysprint_state_v1_recovery";

export const DEFAULT_WEEKLY_GOAL_MINUTES = 600;
export const DEFAULT_FOCUS_PRESET_MINUTES = 25;
export const DEFAULT_ANALYTICS_WINDOW_DAYS = 30;
export const DEFAULT_DAILY_AVAILABLE_MINUTES = 120;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type LoadResult =
  | { state: StudySprintState; source: "empty" | "loaded"; notice?: string }
  | { state: StudySprintState; source: "recovered"; notice: string };

export type SaveResult = { ok: true } | { ok: false; reason: "quota" | "unavailable" | "unknown" };

export function createInitialState(): StudySprintState {
  return {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    weeklyGoalMinutes: DEFAULT_WEEKLY_GOAL_MINUTES,
    sessions: [],
    examProfile: {
      enabled: false,
      examName: "",
      examDate: null,
      targetOutcome: "",
      intensity: "moderate",
      dailyAvailableMinutes: DEFAULT_DAILY_AVAILABLE_MINUTES,
      weaknessNotes: [],
    },
    activePlan: null,
    planHistory: [],
    focusTimer: { presetMinutes: DEFAULT_FOCUS_PRESET_MINUTES },
    preferences: {
      hasLoadedSampleData: false,
      analyticsWindowDays: DEFAULT_ANALYTICS_WINDOW_DAYS,
    },
  };
}

// The browser's localStorage, or null on the server or when the browser blocks it
// (some private modes throw on access).
export function getBrowserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function resolveStorage(storage?: StorageLike): StorageLike | null {
  return storage ?? getBrowserStorage();
}

const UNAVAILABLE_NOTICE =
  "Saving is turned off in this browser, so your changes will be lost when you close this page.";
const RECOVERY_NOTICE =
  "Your saved study data could not be read, so the app started fresh. A copy of the old data was kept in this browser.";
const VERSION_NOTICE =
  "Your saved study data comes from a different version of the app, so the app started fresh. A copy of the old data was kept in this browser.";

// Keeps exactly one copy of the unreadable value. A new copy replaces the old one.
function keepRecoveryCopy(storage: StorageLike, raw: string): void {
  try {
    storage.setItem(RECOVERY_KEY, raw);
  } catch {
    // The copy is best effort. A full or blocked store must not stop recovery.
  }
}

function hasUnsupportedVersion(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const version = (value as { schemaVersion?: unknown }).schemaVersion;
  return version !== undefined && version !== STORAGE_SCHEMA_VERSION;
}

// `now` decides what "future" means for stored session dates. Tests pass a fixed clock.
export function loadState(storage?: StorageLike, now: Date = new Date()): LoadResult {
  const store = resolveStorage(storage);
  if (!store) {
    return { state: createInitialState(), source: "empty", notice: UNAVAILABLE_NOTICE };
  }

  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { state: createInitialState(), source: "empty", notice: UNAVAILABLE_NOTICE };
  }
  if (raw === null) return { state: createInitialState(), source: "empty" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    keepRecoveryCopy(store, raw);
    return { state: createInitialState(), source: "recovered", notice: RECOVERY_NOTICE };
  }

  if (hasUnsupportedVersion(parsed)) {
    keepRecoveryCopy(store, raw);
    return { state: createInitialState(), source: "recovered", notice: VERSION_NOTICE };
  }

  const state = parseStoredState(parsed, todayLocalKey(now));
  if (!state) {
    keepRecoveryCopy(store, raw);
    return { state: createInitialState(), source: "recovered", notice: RECOVERY_NOTICE };
  }
  return { state, source: "loaded" };
}

function classifyWriteError(error: unknown): "quota" | "unknown" {
  if (typeof error !== "object" || error === null) return "unknown";
  const { name, code } = error as { name?: unknown; code?: unknown };
  const quotaNames = ["QuotaExceededError", "NS_ERROR_DOM_QUOTA_REACHED"];
  if (typeof name === "string" && quotaNames.includes(name)) return "quota";
  if (code === 22 || code === 1014) return "quota";
  return "unknown";
}

export function saveState(state: StudySprintState, storage?: StorageLike): SaveResult {
  const store = resolveStorage(storage);
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (error) {
    if (typeof error === "object" && error !== null && (error as { name?: unknown }).name === "SecurityError") {
      return { ok: false, reason: "unavailable" };
    }
    return { ok: false, reason: classifyWriteError(error) };
  }
}

// The running timer lives in this tab's sessionStorage. Best effort: a blocked store must not stop Clear All.
export function clearTimerKey(): void {
  try {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(TIMER_STORAGE_KEY);
  } catch {
    // Nothing to remove when the browser blocks sessionStorage.
  }
}

// Removes the app state, any recovery copy and the saved timer. Used by Clear All.
export function clearState(storage?: StorageLike): SaveResult {
  clearTimerKey();
  const store = resolveStorage(storage);
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.removeItem(STORAGE_KEY);
    store.removeItem(RECOVERY_KEY);
    return { ok: true };
  } catch {
    return { ok: false, reason: "unknown" };
  }
}

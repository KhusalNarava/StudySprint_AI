// Focus timer state machine. Pure and free of React, the DOM and the clock: every function that
// needs the time takes `nowMs` (milliseconds, like Date.now()). Nothing here mutates its input.
//
// Elapsed time is computed from timestamps, never counted tick by tick, so a throttled or
// sleeping tab still reports exactly the time that passed (TRD section 11).

import { z } from "zod";
import {
  MAX_FOCUS_PRESET_MINUTES,
  MAX_SESSION_MINUTES,
  MIN_FOCUS_PRESET_MINUTES,
  MIN_SESSION_MINUTES,
} from "./schemas";

export type TimerPhase = "idle" | "running" | "paused" | "finished";

export interface TimerState {
  readonly phase: TimerPhase;
  /** The length chosen for this timer, in milliseconds. */
  readonly targetMs: number;
  /** When the current run segment began. Set only while running. */
  readonly startedAtMs: number | null;
  /** Time banked before the current run segment (earlier segments, or the final total once finished). */
  readonly accumulatedMs: number;
  /** When the timer was paused. Set only while paused. */
  readonly pausedAtMs: number | null;
}

export const PRESETS: readonly number[] = [25, 45, 60];
export const MIN_TIMER_MINUTES = MIN_FOCUS_PRESET_MINUTES;
export const MAX_TIMER_MINUTES = MAX_FOCUS_PRESET_MINUTES;
/** The least elapsed time that can become a study entry. */
export const MIN_LOGGABLE_MS = 60_000;
/** sessionStorage key for a timer that should survive a refresh in the same tab. */
export const TIMER_STORAGE_KEY = "studysprint_timer_v1";

const MS_PER_MINUTE = 60_000;

// ---------------------------------------------------------------- custom duration

export type MinutesValidation =
  | { readonly ok: true; readonly minutes: number }
  | { readonly ok: false; readonly error: string };

const RANGE_HINT = `from ${MIN_TIMER_MINUTES} to ${MAX_TIMER_MINUTES}`;

/** Checks the text of a custom duration field. Whole minutes, 1 to 240. */
export function validateCustomMinutes(input: string): MinutesValidation {
  const text = input.trim();
  if (text === "") return { ok: false, error: `Enter the number of minutes, ${RANGE_HINT}.` };
  if (/^-\d/.test(text)) {
    return { ok: false, error: `Enter at least ${MIN_TIMER_MINUTES} minute, a negative time is not possible.` };
  }
  if (/^\d*[.,]\d+$/.test(text)) {
    return { ok: false, error: "Use whole minutes, for example 45." };
  }
  if (!/^\d+$/.test(text)) {
    return { ok: false, error: `Use digits only, for example 50 (${RANGE_HINT}).` };
  }
  const minutes = Number(text);
  if (minutes < MIN_TIMER_MINUTES) {
    return { ok: false, error: `Enter at least ${MIN_TIMER_MINUTES} minute.` };
  }
  if (minutes > MAX_TIMER_MINUTES) {
    return { ok: false, error: `The longest timer is ${MAX_TIMER_MINUTES} minutes (4 hours). Enter ${RANGE_HINT}.` };
  }
  return { ok: true, minutes };
}

// ---------------------------------------------------------------- state machine

/** A new idle timer. `targetMinutes` must be a whole number from 1 to 240 (check text with validateCustomMinutes). */
export function createTimer(targetMinutes: number): TimerState {
  if (!Number.isInteger(targetMinutes) || targetMinutes < MIN_TIMER_MINUTES || targetMinutes > MAX_TIMER_MINUTES) {
    throw new RangeError(`Timer length must be a whole number from ${MIN_TIMER_MINUTES} to ${MAX_TIMER_MINUTES} minutes.`);
  }
  return { phase: "idle", targetMs: targetMinutes * MS_PER_MINUTE, startedAtMs: null, accumulatedMs: 0, pausedAtMs: null };
}

function validClock(nowMs: number): boolean {
  return Number.isFinite(nowMs);
}

/** Milliseconds that have really passed on this timer. Never above the target. */
export function elapsedMs(state: TimerState, nowMs: number): number {
  let elapsed = state.accumulatedMs;
  if (state.phase === "running" && state.startedAtMs !== null && validClock(nowMs)) {
    // A clock set backwards never subtracts time.
    elapsed += Math.max(0, nowMs - state.startedAtMs);
  }
  return Math.min(Math.max(elapsed, 0), state.targetMs);
}

export function remainingMs(state: TimerState, nowMs: number): number {
  return state.targetMs - elapsedMs(state, nowMs);
}

/** True when the full target has been reached. An idle timer is never complete. */
export function isComplete(state: TimerState, nowMs: number): boolean {
  return state.phase !== "idle" && elapsedMs(state, nowMs) >= state.targetMs;
}

/** Idle to running. Any other phase returns the same object. */
export function start(state: TimerState, nowMs: number): TimerState {
  if (state.phase !== "idle" || !validClock(nowMs)) return state;
  return { ...state, phase: "running", startedAtMs: nowMs, accumulatedMs: 0, pausedAtMs: null };
}

/** Running to finished once the target is reached; the elapsed time is clamped to the target. */
export function tick(state: TimerState, nowMs: number): TimerState {
  if (state.phase !== "running" || !isComplete(state, nowMs)) return state;
  return { ...state, phase: "finished", startedAtMs: null, accumulatedMs: state.targetMs, pausedAtMs: null };
}

/** Running to paused, banking the time so far. A timer that already reached its target finishes instead. */
export function pause(state: TimerState, nowMs: number): TimerState {
  if (state.phase !== "running" || !validClock(nowMs)) return state;
  const ticked = tick(state, nowMs);
  if (ticked !== state) return ticked;
  return { ...state, phase: "paused", startedAtMs: null, accumulatedMs: elapsedMs(state, nowMs), pausedAtMs: nowMs };
}

/** Paused to running. The time spent paused is not counted. */
export function resume(state: TimerState, nowMs: number): TimerState {
  if (state.phase !== "paused" || !validClock(nowMs)) return state;
  return { ...state, phase: "running", startedAtMs: nowMs, pausedAtMs: null };
}

/** Ends a running or paused timer early. The elapsed time so far is kept. */
export function stop(state: TimerState, nowMs: number): TimerState {
  if ((state.phase !== "running" && state.phase !== "paused") || !validClock(nowMs)) return state;
  return { ...state, phase: "finished", startedAtMs: null, accumulatedMs: elapsedMs(state, nowMs), pausedAtMs: null };
}

/** Back to idle with the same length. An idle timer returns the same object. */
export function reset(state: TimerState): TimerState {
  if (state.phase === "idle") return state;
  return { phase: "idle", targetMs: state.targetMs, startedAtMs: null, accumulatedMs: 0, pausedAtMs: null };
}

// ---------------------------------------------------------------- logging

/** A session can become a study entry only from one full minute of elapsed time. */
export function canLogSession(elapsed: number): boolean {
  return Number.isFinite(elapsed) && elapsed >= MIN_LOGGABLE_MS;
}

/** Whole minutes for the entry form: rounded to the nearest, at least 1, at most 1440. */
export function minutesForLog(elapsed: number): number {
  if (!Number.isFinite(elapsed)) return MIN_SESSION_MINUTES;
  return Math.min(MAX_SESSION_MINUTES, Math.max(MIN_SESSION_MINUTES, Math.round(elapsed / MS_PER_MINUTE)));
}

// ---------------------------------------------------------------- display

/** "12 min 3 s", "25 min", "42 s". Whole seconds, rounded down. For spoken and written summaries. */
export function describeElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

/** Clock text for a time in milliseconds. A countdown uses "up", so it reads 00:01 until the last instant. */
export function formatClockMs(ms: number, rounding: "down" | "up" | "nearest" = "down"): string {
  const seconds = ms / 1000;
  const whole = rounding === "up" ? Math.ceil(seconds) : rounding === "nearest" ? Math.round(seconds) : Math.floor(seconds);
  return formatClock(whole);
}

/** "25:00", or "1:05:09" from one hour up. Takes whole seconds. */
export function formatClock(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

// ---------------------------------------------------------------- persistence (same tab)

const MAX_TARGET_MS = MAX_TIMER_MINUTES * MS_PER_MINUTE;
const TimestampSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

// strictObject: an unknown key (including "__proto__") makes the whole value invalid.
const StoredTimerSchema = z
  .strictObject({
    phase: z.enum(["idle", "running", "paused", "finished"]),
    targetMs: z.number().int().min(MIN_TIMER_MINUTES * MS_PER_MINUTE).max(MAX_TARGET_MS),
    startedAtMs: TimestampSchema.nullable(),
    accumulatedMs: z.number().int().nonnegative().max(MAX_TARGET_MS),
    pausedAtMs: TimestampSchema.nullable(),
  })
  .refine((t) => t.targetMs % MS_PER_MINUTE === 0, { error: "Target must be whole minutes." })
  .refine((t) => t.accumulatedMs <= t.targetMs, { error: "Elapsed time is above the target." })
  .refine(
    (t) =>
      (t.phase === "idle" && t.startedAtMs === null && t.pausedAtMs === null && t.accumulatedMs === 0) ||
      (t.phase === "running" && t.startedAtMs !== null && t.pausedAtMs === null) ||
      (t.phase === "paused" && t.startedAtMs === null && t.pausedAtMs !== null) ||
      (t.phase === "finished" && t.startedAtMs === null && t.pausedAtMs === null),
    { error: "Phase does not match the timestamps." },
  );

export function serializeTimer(state: TimerState): string {
  return JSON.stringify({
    phase: state.phase,
    targetMs: state.targetMs,
    startedAtMs: state.startedAtMs,
    accumulatedMs: state.accumulatedMs,
    pausedAtMs: state.pausedAtMs,
  });
}

/** Reads a stored timer. Anything unreadable, unexpected or inconsistent gives null. */
export function parseStoredTimer(raw: string | null | undefined): TimerState | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 1000) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = StoredTimerSchema.safeParse(value);
  if (!parsed.success) return null;
  const { phase, targetMs, startedAtMs, accumulatedMs, pausedAtMs } = parsed.data;
  return { phase, targetMs, startedAtMs, accumulatedMs, pausedAtMs };
}

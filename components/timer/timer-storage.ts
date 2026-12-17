import {
  TIMER_STORAGE_KEY,
  parseStoredTimer,
  serializeTimer,
  type TimerState,
} from "@/lib/timer";

// sessionStorage keeps a timer across a page refresh and across switching views, and it ends when the tab closes.
// Every call is wrapped: private modes and full storage must never break the timer.

export function readStoredTimer(): TimerState | null {
  try {
    return parseStoredTimer(window.sessionStorage.getItem(TIMER_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** An idle timer has nothing worth keeping, so its entry is removed. */
export function writeStoredTimer(state: TimerState): void {
  try {
    if (state.phase === "idle") {
      window.sessionStorage.removeItem(TIMER_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(TIMER_STORAGE_KEY, serializeTimer(state));
    }
  } catch {
    // The timer still works for this visit; it just will not survive a refresh.
  }
}

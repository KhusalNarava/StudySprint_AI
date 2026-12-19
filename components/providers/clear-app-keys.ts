// Clear all data removes every localStorage key the app owns, in this one place. A new key the app
// starts to keep must be added here (and to the "Clear all data keys" note in docs/design-notes.md).
//
// The speaker preference (studysprint_sound_v1) is left alone on purpose: it is a device setting,
// not study data, so Clear all data keeps the student's choice of sound on or off.

import { clearPlan, PLAN_STORAGE_KEY } from "@/components/coach/plan-storage";
import { CELEBRATED_STORAGE_KEY } from "@/lib/celebrate";
import { CHART_MODE_STORAGE_KEY } from "@/lib/chart-data";
import { DAILY_GOAL_STORAGE_KEY } from "@/lib/consistency";
import { RECOVERY_KEY, STORAGE_KEY, clearState, type SaveResult } from "@/lib/storage";
import { TIMER_STORAGE_KEY } from "@/lib/timer";

/** Keys removed from localStorage besides the main state and its recovery copy. The plan key is removed through clearPlan(). */
const EXTRA_LOCAL_KEYS = [DAILY_GOAL_STORAGE_KEY, CELEBRATED_STORAGE_KEY, CHART_MODE_STORAGE_KEY] as const;

/** Every key Clear all data removes (the timer key lives in sessionStorage, the rest in localStorage). */
export const CLEARED_APP_KEYS: readonly string[] = [
  STORAGE_KEY,
  RECOVERY_KEY,
  TIMER_STORAGE_KEY,
  PLAN_STORAGE_KEY,
  ...EXTRA_LOCAL_KEYS,
];

export function clearAllAppKeys(): SaveResult {
  // Main state, recovery copy and the saved timer.
  const result = clearState();
  for (const key of EXTRA_LOCAL_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // A blocked store has nothing to remove; the other keys must still be tried.
    }
  }
  // Removes the saved plan and tells the Coach screen, which reads it live, so no stale plan stays on screen.
  clearPlan();
  return result;
}
"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * The speaker (mute) preference. Its own localStorage key, apart from the study store, so old data
 * loads unchanged. Sound is on unless the student turned it off. The sound engine reads
 * isSoundEnabled() in its submit handler; the header toggle uses useSoundEnabled().
 */
export const SOUND_PREF_KEY = "studysprint_sound_v1";

const listeners = new Set<() => void>();
// Fallback when storage cannot be written.
let memory: boolean | null = null;

function read(): boolean {
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== "off";
  } catch {
    // Storage blocked (private mode, policy): keep the default.
    return true;
  }
}

/** Current preference, for event handlers. True on the server. */
export function isSoundEnabled(): boolean {
  return typeof window === "undefined" ? true : read();
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "on" : "off");
    memory = null;
  } catch {
    // Storage blocked: the toggle still works for this page view.
    memory = enabled;
  }
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SOUND_PREF_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(): boolean {
  return memory ?? read();
}

/** [enabled, setEnabled]. Persists across reloads and syncs between tabs. */
export function useSoundEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(subscribe, snapshot, () => true);
  const set = useCallback((next: boolean) => setSoundEnabled(next), []);
  return [enabled, set];
}

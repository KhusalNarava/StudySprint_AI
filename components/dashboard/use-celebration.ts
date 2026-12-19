"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { isSoundEnabled } from "@/components/system/sound-pref";
import {
  clearMarkerForSession,
  loadMarkers,
  markDay,
  markWeek,
  shouldCelebrate,
  weekKey,
  type Celebration,
  type CelebrationTotals,
} from "@/lib/celebrate";
import { celebrateDaily, celebrateWeekly } from "@/lib/confetti";
import { loadDailyGoal, subjectsStudiedToday } from "@/lib/consistency";
import { weeklyLoggedMinutes } from "@/lib/selectors";
import { playChime } from "@/lib/sound";
import type { StudySession } from "@/lib/types";

// ---------------------------------------------------------------- "Weekly goal hit" banner signal

/** How long the banner stays when nobody closes it. */
export const WEEKLY_BANNER_MS = 8000;

let bannerVisible = false;
let bannerTimer: ReturnType<typeof setTimeout> | undefined;
const bannerListeners = new Set<() => void>();

function setBanner(visible: boolean): void {
  if (bannerTimer !== undefined) clearTimeout(bannerTimer);
  bannerTimer = undefined;
  if (visible) bannerTimer = setTimeout(() => setBanner(false), WEEKLY_BANNER_MS);
  if (bannerVisible === visible) return;
  bannerVisible = visible;
  for (const listener of bannerListeners) listener();
}

function subscribeBanner(listener: () => void): () => void {
  bannerListeners.add(listener);
  return () => bannerListeners.delete(listener);
}

/** [visible, hide]. True for a few seconds after a save pushed the week over its goal. */
export function useWeeklyBanner(): [boolean, () => void] {
  const visible = useSyncExternalStore(subscribeBanner, () => bannerVisible, () => false);
  const hide = useCallback(() => setBanner(false), []);
  return [visible, hide];
}

// ---------------------------------------------------------------- celebration

export interface SaveCelebrationInput {
  /** The sessions before the save. */
  sessions: readonly StudySession[];
  /** The session that was just saved as new. */
  session: StudySession;
  today: string;
  weeklyGoalMinutes: number;
  /** Defaults to the saved daily goal. */
  dailyGoal?: number;
}

function totals(sessions: readonly StudySession[], today: string): CelebrationTotals {
  return { subjectsToday: subjectsStudiedToday(sessions, today), weekMinutes: weeklyLoggedMinutes(sessions, today) };
}

/**
 * Runs the feedback for a NEW session: the chime (inside the submit handler, so it counts as a user
 * gesture), and, when `shouldCelebrate` says the save crossed a goal, confetti and the markers that make
 * each day and week celebrate once. Edits, deletes, undo, sample data and loads never call this.
 * The result is what the Undo of this save needs to clear again.
 */
export function celebrateNewSession(input: SaveCelebrationInput): Celebration {
  const { sessions, session, today, weeklyGoalMinutes } = input;
  const enabled = isSoundEnabled();
  const result = shouldCelebrate(
    totals(sessions, today),
    totals([...sessions, session], today),
    { dailySubjects: input.dailyGoal ?? loadDailyGoal(), weeklyMinutes: weeklyGoalMinutes },
    loadMarkers(),
    "new-session",
    { today, sessionDate: session.date },
  );

  // One chime per save: the brightest that applies.
  playChime(result.weekly ? "weekly" : result.daily ? "daily" : "session", { enabled });

  if (result.daily) markDay(today);
  if (result.weekly) markWeek(weekKey(today));
  // Both at once: the bigger weekly burst already covers the daily one.
  if (result.weekly) {
    setBanner(true);
    void celebrateWeekly();
  } else if (result.daily) {
    void celebrateDaily();
  }
  return result;
}

/** Undo of the save that celebrated: the same goal can celebrate again when it is saved again. */
export function undoCelebration(session: StudySession, result: Celebration): void {
  if (!result.daily && !result.weekly) return;
  clearMarkerForSession(session.date, result);
  if (result.weekly) setBanner(false);
}

/** The celebration for the current data, ready for a submit handler. */
export function useCelebration() {
  const { state, today } = useStudy();
  const { sessions, weeklyGoalMinutes } = state;
  const celebrate = useCallback(
    (session: StudySession) => celebrateNewSession({ sessions, session, today, weeklyGoalMinutes }),
    [sessions, today, weeklyGoalMinutes],
  );
  return { celebrate, undo: undoCelebration };
}

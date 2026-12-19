import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  WEEKLY_BANNER_MS,
  celebrateNewSession,
  undoCelebration,
  useWeeklyBanner,
} from "@/components/dashboard/use-celebration";
import { CELEBRATED_STORAGE_KEY, loadMarkers, shouldCelebrate, weekKey } from "@/lib/celebrate";
import { celebrateDaily, celebrateWeekly } from "@/lib/confetti";
import { SOUND_STORAGE_KEY, playChime } from "@/lib/sound";
import { makeSession } from "../helpers";
import "./_cleanup";

// The decision is the pure function's job (tests/celebrate.test.ts). Here it is replaced, so these tests
// check only what the hook does with each answer: chime, confetti, markers, banner and Undo.
vi.mock("@/lib/celebrate", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/celebrate")>();
  return { ...original, shouldCelebrate: vi.fn() };
});
vi.mock("@/lib/confetti", () => ({
  celebrateDaily: vi.fn(async () => {}),
  celebrateWeekly: vi.fn(async () => {}),
}));
vi.mock("@/lib/sound", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sound")>();
  return { ...original, playChime: vi.fn(() => true) };
});

const TODAY = "2026-12-18";
const decide = vi.mocked(shouldCelebrate);

function save(result: { daily: boolean; weekly: boolean }, sessionDate = TODAY) {
  decide.mockReturnValue(result);
  const session = makeSession({ date: sessionDate, subject: "Physics", minutes: 45 });
  const celebrated = celebrateNewSession({ sessions: [], session, today: TODAY, weeklyGoalMinutes: 600, dailyGoal: 1 });
  return { session, celebrated };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  // Closes the banner (it is module state) so the next test starts hidden.
  const hook = renderHook(() => useWeeklyBanner());
  act(() => hook.result.current[1]());
  vi.useRealTimers();
});

describe("celebrateNewSession", () => {
  it("asks the pure function with the totals before and after, the goals, the markers and the saved date", () => {
    const first = makeSession({ date: TODAY, subject: "Physics", minutes: 45 });
    decide.mockReturnValue({ daily: false, weekly: false });
    celebrateNewSession({ sessions: [], session: first, today: TODAY, weeklyGoalMinutes: 600, dailyGoal: 2 });
    expect(decide).toHaveBeenCalledWith(
      { subjectsToday: 0, weekMinutes: 0 },
      { subjectsToday: 1, weekMinutes: 45 },
      { dailySubjects: 2, weeklyMinutes: 600 },
      { days: [], weeks: [] },
      "new-session",
      { today: TODAY, sessionDate: TODAY },
    );
  });

  it("only chimes softly when nothing was crossed", () => {
    save({ daily: false, weekly: false });
    expect(playChime).toHaveBeenCalledWith("session", { enabled: true });
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(celebrateWeekly).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(CELEBRATED_STORAGE_KEY)).toBeNull();
  });

  it("a daily crossing: brighter chime, small confetti, today is marked, no banner", () => {
    save({ daily: true, weekly: false });
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(playChime).toHaveBeenCalledWith("daily", { enabled: true });
    expect(celebrateDaily).toHaveBeenCalledTimes(1);
    expect(celebrateWeekly).not.toHaveBeenCalled();
    expect(loadMarkers()).toEqual({ days: [TODAY], weeks: [] });
    const banner = renderHook(() => useWeeklyBanner());
    expect(banner.result.current[0]).toBe(false);
  });

  it("a weekly crossing: weekly chime, big confetti, the week is marked and the banner shows, then leaves", () => {
    const banner = renderHook(() => useWeeklyBanner());
    act(() => {
      save({ daily: false, weekly: true });
    });
    expect(playChime).toHaveBeenCalledWith("weekly", { enabled: true });
    expect(celebrateWeekly).toHaveBeenCalledTimes(1);
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(loadMarkers()).toEqual({ days: [], weeks: [weekKey(TODAY)] });
    expect(banner.result.current[0]).toBe(true);
    act(() => {
      vi.advanceTimersByTime(WEEKLY_BANNER_MS + 1);
    });
    expect(banner.result.current[0]).toBe(false);
  });

  it("both at once: one chime and one burst (the weekly one), both markers", () => {
    save({ daily: true, weekly: true });
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(playChime).toHaveBeenCalledWith("weekly", { enabled: true });
    expect(celebrateWeekly).toHaveBeenCalledTimes(1);
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(loadMarkers()).toEqual({ days: [TODAY], weeks: [weekKey(TODAY)] });
  });

  it("passes the muted setting to the chime, so no audio is created", () => {
    window.localStorage.setItem(SOUND_STORAGE_KEY, "off");
    save({ daily: true, weekly: false });
    expect(playChime).toHaveBeenCalledWith("daily", { enabled: false });
    // Sound is separate from confetti: muting keeps the animation.
    expect(celebrateDaily).toHaveBeenCalledTimes(1);
  });

  it("a backdated save never marks or bursts when the pure function says no", () => {
    save({ daily: false, weekly: false }, "2026-12-10");
    expect(decide).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      "new-session",
      { today: TODAY, sessionDate: "2026-12-10" },
    );
    expect(window.localStorage.getItem(CELEBRATED_STORAGE_KEY)).toBeNull();
  });
});

describe("undoCelebration", () => {
  it("clears what that save marked and hides the banner, so the goal can celebrate again", () => {
    const banner = renderHook(() => useWeeklyBanner());
    let saved!: ReturnType<typeof save>;
    act(() => {
      saved = save({ daily: true, weekly: true });
    });
    const { session, celebrated } = saved;
    expect(banner.result.current[0]).toBe(true);
    act(() => undoCelebration(session, celebrated));
    expect(loadMarkers()).toEqual({ days: [], weeks: [] });
    expect(banner.result.current[0]).toBe(false);
  });

  it("does nothing for a save that celebrated nothing", () => {
    const { session, celebrated } = save({ daily: false, weekly: false });
    window.localStorage.setItem(CELEBRATED_STORAGE_KEY, JSON.stringify({ days: [TODAY], weeks: [] }));
    undoCelebration(session, celebrated);
    expect(loadMarkers()).toEqual({ days: [TODAY], weeks: [] });
  });
});

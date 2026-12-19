// Clear all data removes every key the app owns, not only the main state. The speaker preference stays.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { PLAN_STORAGE_KEY } from "@/components/coach/plan-storage";
import { CLEARED_APP_KEYS, clearAllAppKeys } from "@/components/providers/clear-app-keys";
import { StudyApp } from "@/components/providers/study-app";
import { CELEBRATED_STORAGE_KEY } from "@/lib/celebrate";
import { CHART_MODE_STORAGE_KEY } from "@/lib/chart-data";
import { DAILY_GOAL_STORAGE_KEY } from "@/lib/consistency";
import { SOUND_STORAGE_KEY } from "@/lib/sound";
import { RECOVERY_KEY, STORAGE_KEY } from "@/lib/storage";
import { TIMER_STORAGE_KEY } from "@/lib/timer";
import { makeSession } from "../helpers";
import "./_cleanup";
import { fixedNow, renderHistoryApp, seedSessions } from "./provider-test-utils";

const PLAN = JSON.stringify({
  version: 1,
  savedAt: 1,
  source: "local",
  plan: {
    mode: "plan",
    summary: "Start with Physics.",
    days: [
      {
        date: "2026-12-18",
        items: [{ subject: "Physics", topic: "Optics", minutes: 30, method: "rebuild", reason: "Not studied for 6 days.", youtubeSearchQuery: "physics optics" }],
      },
    ],
    warnings: [],
  },
});

const LOCAL_KEYS = [STORAGE_KEY, RECOVERY_KEY, PLAN_STORAGE_KEY, DAILY_GOAL_STORAGE_KEY, CELEBRATED_STORAGE_KEY, CHART_MODE_STORAGE_KEY];

function seedEveryKey(): void {
  seedSessions([makeSession({ id: "a", subject: "Physics", date: "2026-12-15" })]);
  window.localStorage.setItem(RECOVERY_KEY, "old unreadable copy");
  window.localStorage.setItem(PLAN_STORAGE_KEY, PLAN);
  window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "3");
  window.localStorage.setItem(CELEBRATED_STORAGE_KEY, '{"days":[],"weeks":[]}');
  window.localStorage.setItem(CHART_MODE_STORAGE_KEY, "donut");
  window.localStorage.setItem(SOUND_STORAGE_KEY, "on");
  window.sessionStorage.setItem(TIMER_STORAGE_KEY, "{}");
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("Clear all data keys", () => {
  it("lists every key the app clears", () => {
    expect([...CLEARED_APP_KEYS].sort()).toEqual(
      [STORAGE_KEY, RECOVERY_KEY, TIMER_STORAGE_KEY, PLAN_STORAGE_KEY, DAILY_GOAL_STORAGE_KEY, CELEBRATED_STORAGE_KEY, CHART_MODE_STORAGE_KEY].sort(),
    );
    expect(CLEARED_APP_KEYS).not.toContain(SOUND_STORAGE_KEY);
  });

  it("the Clear all data button removes them all, keeps the sound key and offers no Undo", async () => {
    const user = userEvent.setup();
    seedEveryKey();
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Clear all data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Clear all data?" }));
    await user.click(confirm.getByRole("button", { name: "Clear all data" }));
    await screen.findByText("All data cleared");

    // The app saves its empty state again right after a clear, so the main key holds an empty list, not old sessions.
    const main = window.localStorage.getItem(STORAGE_KEY);
    expect(main === null || JSON.parse(main).sessions.length === 0).toBe(true);
    for (const key of LOCAL_KEYS.filter((k) => k !== STORAGE_KEY)) expect(window.localStorage.getItem(key), key).toBeNull();
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("on");
    expect(screen.queryByRole("button", { name: /^Undo/ })).toBeNull();
  });

  it("clearAllAppKeys keeps trying the other keys and returns normally", () => {
    seedEveryKey();
    expect(clearAllAppKeys().ok).toBe(true);
    for (const key of LOCAL_KEYS) expect(window.localStorage.getItem(key), key).toBeNull();
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("on");
  });

  it("the Coach screen drops a saved plan at once, with no reload", async () => {
    seedEveryKey();
    window.location.hash = "#coach";
    render(<StudyApp now={fixedNow} />);
    expect(await screen.findByRole("heading", { name: "Your saved plan" })).toBeInTheDocument();

    act(() => {
      clearAllAppKeys();
    });
    expect(screen.queryByRole("heading", { name: "Your saved plan" })).toBeNull();
  });
});
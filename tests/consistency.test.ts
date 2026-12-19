import { describe, expect, it } from "vitest";
import {
  DAILY_GOAL_STORAGE_KEY,
  DEFAULT_DAILY_GOAL,
  currentStreak,
  dailyGoalMet,
  loadDailyGoal,
  parseDailyGoal,
  saveDailyGoal,
  subjectsStudiedToday,
} from "../lib/consistency";
import { STORAGE_KEY } from "../lib/storage";
import { deepFreeze, makeMemoryStorage, makeSession } from "./helpers";

const TODAY = "2026-12-18";

function on(date: string, subject = "Maths") {
  return makeSession({ date, subject });
}

describe("subjectsStudiedToday", () => {
  it("is 0 with no sessions", () => {
    expect(subjectsStudiedToday([], TODAY)).toBe(0);
  });

  it("counts different subjects once each, however many sessions", () => {
    const sessions = [on(TODAY, "Maths"), on(TODAY, "maths"), on(TODAY, "Physics"), on(TODAY, "Physics")];
    expect(subjectsStudiedToday(sessions, TODAY)).toBe(2);
  });

  it("ignores backdated and future entries", () => {
    const sessions = [on("2026-12-17"), on("2026-12-19", "Physics"), on("2026-01-01", "History")];
    expect(subjectsStudiedToday(sessions, TODAY)).toBe(0);
  });

  it("returns 0 for an invalid today and does not change its input", () => {
    const sessions = deepFreeze([on(TODAY)]);
    expect(subjectsStudiedToday(sessions, "not-a-date")).toBe(0);
    expect(subjectsStudiedToday(sessions, TODAY)).toBe(1);
  });
});

describe("dailyGoalMet", () => {
  it("is false below the goal and true at or above it", () => {
    expect(dailyGoalMet(0, 1)).toBe(false);
    expect(dailyGoalMet(1, 1)).toBe(true);
    expect(dailyGoalMet(2, 3)).toBe(false);
    expect(dailyGoalMet(3, 3)).toBe(true);
    expect(dailyGoalMet(5, 3)).toBe(true);
  });

  it("treats a bad goal as the default of 1 and a bad count as not met", () => {
    expect(dailyGoalMet(1, 0)).toBe(true);
    expect(dailyGoalMet(0, 0)).toBe(false);
    expect(dailyGoalMet(1, Number.NaN)).toBe(true);
    expect(dailyGoalMet(Number.NaN, 1)).toBe(false);
    expect(dailyGoalMet(5, 99)).toBe(true);
    expect(dailyGoalMet(1, 99)).toBe(true);
  });
});

describe("currentStreak", () => {
  it("is 0 with no sessions", () => {
    expect(currentStreak([], TODAY, 1)).toBe(0);
  });

  it("counts today alone as 1", () => {
    expect(currentStreak([on(TODAY)], TODAY, 1)).toBe(1);
  });

  it("counts consecutive days ending today", () => {
    const sessions = [on(TODAY), on("2026-12-17"), on("2026-12-16")];
    expect(currentStreak(sessions, TODAY, 1)).toBe(3);
  });

  it("keeps the streak alive while today is not met yet (ends yesterday)", () => {
    const sessions = [on("2026-12-17"), on("2026-12-16")];
    expect(currentStreak(sessions, TODAY, 1)).toBe(2);
  });

  it("drops to 0 after a whole day is missed", () => {
    expect(currentStreak([on("2026-12-16"), on("2026-12-15")], TODAY, 1)).toBe(0);
  });

  it("stops at the first gap", () => {
    const sessions = [on(TODAY), on("2026-12-17"), on("2026-12-15"), on("2026-12-14")];
    expect(currentStreak(sessions, TODAY, 1)).toBe(2);
  });

  it("needs the goal in different subjects on every day", () => {
    const sessions = [
      on(TODAY, "Maths"),
      on(TODAY, "Physics"),
      on("2026-12-17", "Maths"),
      on("2026-12-17", "maths"),
      on("2026-12-16", "Maths"),
      on("2026-12-16", "Physics"),
    ];
    expect(currentStreak(sessions, TODAY, 2)).toBe(1);
    expect(currentStreak(sessions, TODAY, 1)).toBe(3);
  });

  it("does not count future days", () => {
    const sessions = [on("2026-12-19"), on("2026-12-20")];
    expect(currentStreak(sessions, TODAY, 1)).toBe(0);
    expect(currentStreak([...sessions, on(TODAY)], TODAY, 1)).toBe(1);
  });

  it("crosses a month and a year boundary", () => {
    const sessions = [on("2027-01-01"), on("2026-12-31"), on("2026-12-30")];
    expect(currentStreak(sessions, "2027-01-01", 1)).toBe(3);
  });

  it("crosses a leap day", () => {
    const sessions = [on("2028-03-01"), on("2028-02-29"), on("2028-02-28")];
    expect(currentStreak(sessions, "2028-03-01", 1)).toBe(3);
  });

  it("is 0 for an invalid today or a date before the supported range", () => {
    expect(currentStreak([on(TODAY)], "bad", 1)).toBe(0);
    expect(currentStreak([], "0000-01-01", 1)).toBe(0);
  });

  it("is not changed by input order", () => {
    const sessions = [on("2026-12-16"), on(TODAY), on("2026-12-17")];
    expect(currentStreak(sessions, TODAY, 1)).toBe(3);
    expect(currentStreak([...sessions].reverse(), TODAY, 1)).toBe(3);
  });
});

describe("parseDailyGoal", () => {
  it("accepts whole numbers 1 to 5 as numbers or text", () => {
    for (const goal of [1, 2, 3, 4, 5]) {
      expect(parseDailyGoal(goal)).toBe(goal);
      expect(parseDailyGoal(String(goal))).toBe(goal);
    }
    expect(parseDailyGoal(" 3 ")).toBe(3);
  });

  it("falls back to 1 for anything else", () => {
    for (const bad of [0, 6, -1, 2.5, "2.5", "0", "6", "05x", "abc", "", "  ", null, undefined, Number.NaN, Infinity, {}, [], true]) {
      expect(parseDailyGoal(bad)).toBe(DEFAULT_DAILY_GOAL);
    }
  });
});

describe("daily goal storage", () => {
  it("uses its own key, not the main state key", () => {
    expect(DAILY_GOAL_STORAGE_KEY).toBe("studysprint_daily_goal_v1");
    expect(DAILY_GOAL_STORAGE_KEY).not.toBe(STORAGE_KEY);
  });

  it("defaults to 1 when nothing is saved", () => {
    expect(loadDailyGoal(makeMemoryStorage())).toBe(1);
  });

  it("round-trips a saved goal and writes only its own key", () => {
    const storage = makeMemoryStorage();
    expect(saveDailyGoal(3, storage)).toEqual({ ok: true });
    expect(loadDailyGoal(storage)).toBe(3);
    expect([...storage.data.keys()]).toEqual([DAILY_GOAL_STORAGE_KEY]);
  });

  it("falls back to 1 for a damaged saved value", () => {
    for (const bad of ["abc", "9", "-2", "2.5", "{}", "null", ""]) {
      expect(loadDailyGoal(makeMemoryStorage({ [DAILY_GOAL_STORAGE_KEY]: bad }))).toBe(1);
    }
  });

  it("refuses to save a goal outside 1 to 5 and writes nothing", () => {
    const storage = makeMemoryStorage();
    for (const bad of [0, 6, 2.5, Number.NaN]) {
      expect(saveDailyGoal(bad, storage).ok).toBe(false);
    }
    expect(storage.data.size).toBe(0);
  });

  it("does not throw when storage throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
      },
      removeItem: () => undefined,
    };
    expect(loadDailyGoal(broken)).toBe(1);
    expect(saveDailyGoal(2, broken)).toEqual({ ok: false, reason: "quota" });
  });
});

import { describe, expect, it } from "vitest";
import {
  CELEBRATED_STORAGE_KEY,
  MAX_DAY_MARKERS,
  clearMarkerForSession,
  loadMarkers,
  markDay,
  markWeek,
  parseMarkers,
  shouldCelebrate,
  weekKey,
} from "../lib/celebrate";
import type { CelebrationMarkers, CelebrationTotals } from "../lib/celebrate";
import { STORAGE_KEY } from "../lib/storage";
import { deepFreeze, makeMemoryStorage } from "./helpers";

const TODAY = "2026-12-18"; // a Friday; its week starts Monday 2026-12-14
const WEEK = "2026-12-14";
const GOALS = { dailySubjects: 1, weeklyMinutes: 600 };
const NONE: CelebrationMarkers = { days: [], weeks: [] };
const CTX = { today: TODAY, sessionDate: TODAY };

function totals(subjectsToday: number, weekMinutes: number): CelebrationTotals {
  return { subjectsToday, weekMinutes };
}

describe("weekKey", () => {
  it("is the Monday of the local week", () => {
    expect(weekKey("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekKey("2026-12-18")).toBe("2026-12-14"); // Friday
    expect(weekKey("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(weekKey("2026-12-21")).toBe("2026-12-21"); // next Monday
  });

  it("crosses a year boundary and rejects a bad date", () => {
    expect(weekKey("2027-01-01")).toBe("2026-12-28");
    expect(weekKey("nope")).toBe("");
  });
});

describe("shouldCelebrate", () => {
  it("celebrates the daily goal on the first session of the day", () => {
    const result = shouldCelebrate(totals(0, 100), totals(1, 130), GOALS, NONE, "new-session", CTX);
    expect(result).toEqual({ daily: true, weekly: false });
  });

  it("does not celebrate a second session the same day (already at the goal)", () => {
    expect(shouldCelebrate(totals(1, 130), totals(1, 160), GOALS, NONE, "new-session", CTX)).toEqual({
      daily: false,
      weekly: false,
    });
  });

  it("celebrates only when a multi-subject goal is reached exactly, not before", () => {
    const goals = { dailySubjects: 3, weeklyMinutes: 6000 };
    expect(shouldCelebrate(totals(0, 0), totals(1, 30), goals, NONE, "new-session", CTX).daily).toBe(false);
    expect(shouldCelebrate(totals(1, 30), totals(2, 60), goals, NONE, "new-session", CTX).daily).toBe(false);
    expect(shouldCelebrate(totals(2, 60), totals(3, 90), goals, NONE, "new-session", CTX).daily).toBe(true);
    expect(shouldCelebrate(totals(3, 90), totals(4, 120), goals, NONE, "new-session", CTX).daily).toBe(false);
  });

  it("celebrates the weekly goal when a save crosses it", () => {
    const result = shouldCelebrate(totals(1, 570), totals(1, 600), GOALS, NONE, "new-session", CTX);
    expect(result).toEqual({ daily: false, weekly: true });
  });

  it("does not celebrate the weekly goal one minute short, or when already above it", () => {
    expect(shouldCelebrate(totals(1, 500), totals(1, 599), GOALS, NONE, "new-session", CTX).weekly).toBe(false);
    expect(shouldCelebrate(totals(1, 600), totals(1, 700), GOALS, NONE, "new-session", CTX).weekly).toBe(false);
  });

  it("can celebrate both goals with one save", () => {
    const result = shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, NONE, "new-session", CTX);
    expect(result).toEqual({ daily: true, weekly: true });
  });

  it("does not repeat a goal whose day or week marker is set", () => {
    const marked = { days: [TODAY], weeks: [WEEK] };
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, marked, "new-session", CTX)).toEqual({
      daily: false,
      weekly: false,
    });
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, { days: [TODAY], weeks: [] }, "new-session", CTX)).toEqual({
      daily: false,
      weekly: true,
    });
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, { days: [], weeks: [WEEK] }, "new-session", CTX)).toEqual({
      daily: true,
      weekly: false,
    });
  });

  it("is not blocked by a marker for another day or another week", () => {
    const other = { days: ["2026-12-17"], weeks: ["2026-12-07"] };
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, other, "new-session", CTX)).toEqual({
      daily: true,
      weekly: true,
    });
  });

  it.each(["edit", "delete", "undo", "sample", "load"] as const)("never celebrates for source %s", (source) => {
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, NONE, source, CTX)).toEqual({
      daily: false,
      weekly: false,
    });
  });

  it("never celebrates a backdated entry, even when it lifts the weekly total over the goal", () => {
    const backdated = { today: TODAY, sessionDate: "2026-12-16" };
    expect(shouldCelebrate(totals(0, 570), totals(0, 610), GOALS, NONE, "new-session", backdated)).toEqual({
      daily: false,
      weekly: false,
    });
    // Even if the totals look like a daily crossing, the saved date decides.
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, NONE, "new-session", backdated)).toEqual({
      daily: false,
      weekly: false,
    });
  });

  it("never celebrates a future date or an invalid today", () => {
    const future = { today: TODAY, sessionDate: "2026-12-19" };
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, NONE, "new-session", future).daily).toBe(false);
    const bad = { today: "bad", sessionDate: "bad" };
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, NONE, "new-session", bad).daily).toBe(false);
  });

  it("treats a bad daily goal as 1 and a bad weekly goal as never reached", () => {
    const bad = { dailySubjects: 0, weeklyMinutes: 0 };
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), bad, NONE, "new-session", CTX)).toEqual({
      daily: true,
      weekly: false,
    });
  });

  it("ignores non-finite totals and does not change its inputs", () => {
    expect(shouldCelebrate(totals(Number.NaN, 0), totals(1, 0), GOALS, NONE, "new-session", CTX).daily).toBe(false);
    const frozenMarkers = deepFreeze({ days: [] as string[], weeks: [] as string[] });
    expect(shouldCelebrate(totals(0, 0), totals(1, 0), GOALS, frozenMarkers, "new-session", CTX).daily).toBe(true);
  });
});

describe("markers", () => {
  it("uses its own key, not the main state key", () => {
    expect(CELEBRATED_STORAGE_KEY).toBe("studysprint_celebrated_v1");
    expect(CELEBRATED_STORAGE_KEY).not.toBe(STORAGE_KEY);
  });

  it("starts empty and round-trips markDay and markWeek into only its own key", () => {
    const storage = makeMemoryStorage();
    expect(loadMarkers(storage)).toEqual(NONE);
    markDay(TODAY, storage);
    markWeek(WEEK, storage);
    expect(loadMarkers(storage)).toEqual({ days: [TODAY], weeks: [WEEK] });
    expect([...storage.data.keys()]).toEqual([CELEBRATED_STORAGE_KEY]);
  });

  it("does not store a duplicate or an invalid key", () => {
    const storage = makeMemoryStorage();
    markDay(TODAY, storage);
    markDay(TODAY, storage);
    markDay("not-a-date", storage);
    markWeek("", storage);
    expect(loadMarkers(storage)).toEqual({ days: [TODAY], weeks: [] });
  });

  it("keeps only the newest day markers", () => {
    const storage = makeMemoryStorage();
    let day = "2024-01-01";
    const first = day;
    for (let i = 0; i < MAX_DAY_MARKERS + 5; i += 1) {
      markDay(day, storage);
      const date = new Date(2024, 0, 1 + i + 1);
      day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }
    const saved = loadMarkers(storage);
    expect(saved.days).toHaveLength(MAX_DAY_MARKERS);
    expect(saved.days).not.toContain(first);
  });

  it("reads damaged data as empty", () => {
    for (const bad of ["not json", "null", "[]", "5", '"x"', '{"days":"x","weeks":7}', "", null, undefined]) {
      expect(parseMarkers(bad)).toEqual(NONE);
    }
    expect(loadMarkers(makeMemoryStorage({ [CELEBRATED_STORAGE_KEY]: "{broken" }))).toEqual(NONE);
  });

  it("drops invalid entries but keeps the valid ones", () => {
    const raw = JSON.stringify({ days: [TODAY, 5, "x", null, TODAY], weeks: [WEEK, "2026-13-40"] });
    expect(parseMarkers(raw)).toEqual({ days: [TODAY], weeks: [WEEK] });
  });

  it("does not throw when storage is blocked", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => undefined,
    };
    expect(loadMarkers(broken)).toEqual(NONE);
    expect(() => markDay(TODAY, broken)).not.toThrow();
  });
});

describe("clearMarkerForSession (Undo)", () => {
  it("clears the day and week marker of the undone session, so it can celebrate again", () => {
    const storage = makeMemoryStorage();
    markDay(TODAY, storage);
    markWeek(WEEK, storage);

    // Before undo: blocked.
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, loadMarkers(storage), "new-session", CTX)).toEqual({
      daily: false,
      weekly: false,
    });

    const after = clearMarkerForSession(TODAY, undefined, storage);
    expect(after).toEqual(NONE);
    expect(loadMarkers(storage)).toEqual(NONE);

    // Saving the same session again celebrates again.
    expect(shouldCelebrate(totals(0, 570), totals(1, 610), GOALS, loadMarkers(storage), "new-session", CTX)).toEqual({
      daily: true,
      weekly: true,
    });
  });

  it("keeps a marker that the undone save did not set", () => {
    const storage = makeMemoryStorage();
    markDay(TODAY, storage);
    markWeek(WEEK, storage);
    clearMarkerForSession(TODAY, { daily: true, weekly: false }, storage);
    expect(loadMarkers(storage)).toEqual({ days: [], weeks: [WEEK] });
  });

  it("leaves other days and weeks alone and ignores a bad date", () => {
    const storage = makeMemoryStorage();
    markDay("2026-12-17", storage);
    markDay(TODAY, storage);
    markWeek("2026-12-07", storage);
    markWeek(WEEK, storage);
    clearMarkerForSession(TODAY, undefined, storage);
    expect(loadMarkers(storage)).toEqual({ days: ["2026-12-17"], weeks: ["2026-12-07"] });
    expect(clearMarkerForSession("bad", undefined, storage)).toEqual({ days: ["2026-12-17"], weeks: ["2026-12-07"] });
  });

  it("does nothing, and writes nothing, when no marker is set", () => {
    const storage = makeMemoryStorage();
    expect(clearMarkerForSession(TODAY, undefined, storage)).toEqual(NONE);
    expect(storage.data.size).toBe(0);
  });
});

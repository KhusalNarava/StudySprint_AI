import { describe, expect, it } from "vitest";
import {
  CHART_MODE_STORAGE_KEY,
  dailyMinutesLast7,
  lastSevenDaysWindow,
  loadChartMode,
  parseChartMode,
  saveChartMode,
  sparklinePoints,
  subjectShares,
} from "../lib/chart-data";
import { subjectColorVar } from "../lib/subject-color";
import { deepFreeze, makeMemoryStorage, makeSession } from "./helpers";

const TODAY = "2026-12-19"; // a Saturday

describe("lastSevenDaysWindow", () => {
  it("is today and the 6 days before", () => {
    expect(lastSevenDaysWindow(TODAY)).toEqual({ start: "2026-12-13", end: TODAY });
  });
  it("crosses a year boundary", () => {
    expect(lastSevenDaysWindow("2027-01-03")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });
});

describe("subjectShares", () => {
  const window = lastSevenDaysWindow(TODAY);

  it("sums minutes per subject, largest first, with colour and display name", () => {
    const sessions = deepFreeze([
      makeSession({ subject: "physics", date: "2026-12-18", minutes: 60 }),
      makeSession({ subject: "Chemistry", date: "2026-12-19", minutes: 120 }),
      makeSession({ subject: "Physics", date: "2026-12-17", minutes: 60 }),
    ]);
    const shares = subjectShares(sessions, window);
    expect(shares.map((s) => [s.subject, s.minutes, s.percent])).toEqual([
      ["Chemistry", 120, 50],
      ["Physics", 120, 50],
    ]);
    expect(shares[0].color).toBe(subjectColorVar("Chemistry"));
    expect(shares[1].color).toBe(subjectColorVar("physics"));
    expect(shares[0].color).toMatch(/^var\(--subject-[1-8]\)$/);
  });

  it("gives five subjects five different colours (Physics and Literature used to share one)", () => {
    const names = ["Mathematics", "Physics", "Chemistry", "History", "Literature"];
    const sessions = names.map((subject, index) => makeSession({ subject, date: "2026-12-18", minutes: 30 + index }));
    const colours = subjectShares(sessions, window).map((share) => share.color);
    expect(colours).toHaveLength(5);
    expect(new Set(colours).size).toBe(5);
  });

  it("colours a subject the same when a filter or the window hides the others", () => {
    const names = ["Mathematics", "Physics", "Chemistry", "History", "Literature"];
    const all = names.map((subject) => makeSession({ subject, date: "2026-12-18", minutes: 30 }));
    const old = names.slice(1).map((subject) => makeSession({ subject, date: "2026-11-01", minutes: 30 }));
    const full = subjectShares(all, window).find((share) => share.subject === "Mathematics");
    const narrow = subjectShares([all[0], ...old], window).find((share) => share.subject === "Mathematics");
    expect(narrow?.color).toBe(full?.color);
  });
  it("uses the first spelling, shown in Title Case", () => {
    const sessions = [
      makeSession({ subject: "data science", date: "2026-12-18", minutes: 10, createdAt: 5 }),
      makeSession({ subject: "DATA SCIENCE", date: "2026-12-19", minutes: 10, createdAt: 9 }),
    ];
    const shares = subjectShares(sessions, window);
    expect(shares).toHaveLength(1);
    expect(shares[0].subject).toBe("Data Science");
    expect(shares[0].minutes).toBe(20);
    expect(shares[0].percent).toBe(100);
  });

  it("percents add up to exactly 100 (three equal shares)", () => {
    const sessions = ["A", "B", "C"].map((subject) => makeSession({ subject, date: TODAY, minutes: 10 }));
    const shares = subjectShares(sessions, window);
    expect(shares.map((s) => s.percent).sort()).toEqual([33, 33, 34]);
    expect(shares.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
    // Tie on the fraction goes to the first subject key.
    expect(shares[0].percent).toBe(34);
  });

  it("percents add up to 100 for uneven minutes, each within 1 point of the true share", () => {
    const minutes = [7, 11, 13, 17, 19, 23, 29];
    const sessions = minutes.map((m, i) => makeSession({ subject: `S${i}`, date: TODAY, minutes: m }));
    const shares = subjectShares(sessions, window);
    const total = minutes.reduce((a, b) => a + b, 0);
    expect(shares.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
    for (const share of shares) expect(Math.abs(share.percent - (share.minutes / total) * 100)).toBeLessThan(1);
  });

  it("a tiny subject can show 0 percent and the rest still add to 100", () => {
    const sessions = [
      makeSession({ subject: "Big", date: TODAY, minutes: 1000 }),
      makeSession({ subject: "Tiny", date: TODAY, minutes: 1 }),
    ];
    const shares = subjectShares(sessions, window);
    expect(shares.map((s) => s.percent)).toEqual([100, 0]);
  });

  it("window edges: today and 6 days ago count, 7 days ago and tomorrow do not", () => {
    const sessions = [
      makeSession({ subject: "In", date: "2026-12-13", minutes: 10 }),
      makeSession({ subject: "In", date: "2026-12-19", minutes: 10 }),
      makeSession({ subject: "Old", date: "2026-12-12", minutes: 99 }),
      makeSession({ subject: "Future", date: "2026-12-20", minutes: 99 }),
    ];
    const shares = subjectShares(sessions, window);
    expect(shares.map((s) => [s.subject, s.minutes])).toEqual([["In", 20]]);
  });

  it("returns [] for no sessions, an empty window and an invalid or backwards window", () => {
    expect(subjectShares([], window)).toEqual([]);
    expect(subjectShares([makeSession({ date: "2026-12-01" })], window)).toEqual([]);
    expect(subjectShares([makeSession({ date: TODAY })], { start: "bad", end: TODAY })).toEqual([]);
    expect(subjectShares([makeSession({ date: TODAY })], { start: TODAY, end: "2026-12-01" })).toEqual([]);
  });

  it("does not change its input", () => {
    const sessions = deepFreeze([makeSession({ date: TODAY })]);
    expect(() => subjectShares(sessions, window)).not.toThrow();
  });
});

describe("dailyMinutesLast7", () => {
  it("returns exactly 7 points, oldest first, zero filled, ending today", () => {
    const points = dailyMinutesLast7([], TODAY);
    expect(points).toHaveLength(7);
    expect(points[0].date).toBe("2026-12-13");
    expect(points[6].date).toBe(TODAY);
    expect(points.every((p) => p.minutes === 0)).toBe(true);
    expect(points.map((p) => p.label)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  });

  it("adds several sessions on one day and ignores days outside the window", () => {
    const sessions = [
      makeSession({ date: TODAY, minutes: 20 }),
      makeSession({ date: TODAY, minutes: 25, subject: "Other" }),
      makeSession({ date: "2026-12-13", minutes: 5 }),
      makeSession({ date: "2026-12-12", minutes: 500 }),
      makeSession({ date: "2026-12-20", minutes: 500 }),
    ];
    const points = dailyMinutesLast7(sessions, TODAY);
    expect(points.map((p) => p.minutes)).toEqual([5, 0, 0, 0, 0, 0, 45]);
    expect(Object.values(points[6].bySubject).sort((a, b) => a - b)).toEqual([20, 25]);
    expect(points[1].bySubject).toEqual({});
  });

  it("crosses a month boundary", () => {
    const points = dailyMinutesLast7([makeSession({ date: "2026-12-30", minutes: 8 })], "2027-01-02");
    expect(points.map((p) => p.date)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(points[3].minutes).toBe(8);
  });

  it("returns [] for an invalid today", () => {
    expect(dailyMinutesLast7([], "nope")).toEqual([]);
  });
});

describe("sparklinePoints", () => {
  it("maps 0 to the bottom and the max to the top, x spread across the width", () => {
    expect(sparklinePoints([0, 5, 10], 100, 40)).toEqual({ points: "0,40 50,20 100,0", max: 10 });
  });
  it("all zeros is a flat line at the bottom with max 0", () => {
    expect(sparklinePoints([0, 0, 0], 60, 20)).toEqual({ points: "0,20 30,20 60,20", max: 0 });
  });
  it("one value sits in the middle", () => {
    expect(sparklinePoints([4], 100, 10)).toEqual({ points: "50,0", max: 4 });
  });
  it("empty values or a box with no size give an empty string", () => {
    expect(sparklinePoints([], 100, 10).points).toBe("");
    expect(sparklinePoints([1, 2], 0, 10).points).toBe("");
    expect(sparklinePoints([1, 2], 100, -1).points).toBe("");
    expect(sparklinePoints([1, 2], Number.NaN, 10).points).toBe("");
  });
  it("bad values count as 0", () => {
    expect(sparklinePoints([Number.NaN, -3, 2], 20, 10)).toEqual({ points: "0,10 10,10 20,0", max: 2 });
  });
  it("rounds to two decimals", () => {
    expect(sparklinePoints([1, 3], 10, 10).points).toBe("0,6.67 10,0");
  });
});

describe("chart mode", () => {
  it("parses only the three names, else bars", () => {
    expect(parseChartMode("donut")).toBe("donut");
    expect(parseChartMode("trend")).toBe("trend");
    expect(parseChartMode("bars")).toBe("bars");
    for (const bad of ["Donut", "", " bars", "pie", null, undefined, 3, {}, ["donut"]]) {
      expect(parseChartMode(bad)).toBe("bars");
    }
  });

  it("uses its own key", () => {
    expect(CHART_MODE_STORAGE_KEY).toBe("studysprint_chart_mode_v1");
  });

  it("saves and loads, writing only its own key", () => {
    const storage = makeMemoryStorage();
    expect(saveChartMode("trend", storage)).toEqual({ ok: true });
    expect([...storage.data.keys()]).toEqual([CHART_MODE_STORAGE_KEY]);
    expect(loadChartMode(storage)).toBe("trend");
  });

  it("loads bars when nothing or junk is stored", () => {
    expect(loadChartMode(makeMemoryStorage())).toBe("bars");
    expect(loadChartMode(makeMemoryStorage({ [CHART_MODE_STORAGE_KEY]: "{bad" }))).toBe("bars");
  });

  it("refuses a bad mode and writes nothing", () => {
    const storage = makeMemoryStorage();
    expect(saveChartMode("pie" as never, storage)).toEqual({ ok: false, reason: "unknown" });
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
    expect(loadChartMode(broken)).toBe("bars");
    expect(saveChartMode("donut", broken)).toEqual({ ok: false, reason: "quota" });
  });

  it("uses the browser storage when none is passed", () => {
    window.localStorage.removeItem(CHART_MODE_STORAGE_KEY);
    expect(loadChartMode()).toBe("bars");
    saveChartMode("donut");
    expect(loadChartMode()).toBe("donut");
    window.localStorage.removeItem(CHART_MODE_STORAGE_KEY);
  });
});

import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  examDaysRemaining,
  filterSessions,
  groupBySubject,
  inactiveSubjects,
  lastStudiedBySubject,
  minutesBySubject,
  planCompletion,
  sortHistory,
  subjectSuggestions,
  weakestSubject,
  weeklyLoggedMinutes,
  weeklyProgress,
} from "../lib/selectors";
import { createInitialState } from "../lib/storage";
import type { AdaptivePlan } from "../lib/types";
import { makeSession } from "./helpers";

const TODAY = "2026-12-18";

describe("sortHistory", () => {
  it("orders by date descending, then createdAt descending, without mutating the input", () => {
    const a = makeSession({ id: "a", date: "2026-12-10", createdAt: 1 });
    const b = makeSession({ id: "b", date: "2026-12-12", createdAt: 1 });
    const c = makeSession({ id: "c", date: "2026-12-12", createdAt: 5 });
    const d = makeSession({ id: "d", date: "2026-12-01", createdAt: 99 });
    const input = [a, b, c, d];
    expect(sortHistory(input).map((s) => s.id)).toEqual(["c", "b", "a", "d"]);
    expect(input.map((s) => s.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("handles an empty list", () => {
    expect(sortHistory([])).toEqual([]);
  });
});

describe("filterSessions", () => {
  const all = [
    makeSession({ id: "1", subject: "Math", topic: "Algebra", date: "2026-12-01" }),
    makeSession({ id: "2", subject: "Math", topic: "Geometry", date: "2026-12-10" }),
    makeSession({ id: "3", subject: "Physics", topic: "Optics and ALGEBRA tricks", date: "2026-12-10" }),
    makeSession({ id: "4", subject: "Art", topic: "", date: "2026-12-18" }),
  ];
  const ids = (list: ReturnType<typeof filterSessions>) => list.map((s) => s.id);

  it("returns everything with no filters, in input order", () => {
    expect(ids(filterSessions(all, {}))).toEqual(["1", "2", "3", "4"]);
    expect(ids(filterSessions(all, { subjectKey: "", from: "", to: "", query: "  " }))).toEqual(["1", "2", "3", "4"]);
  });

  it("filters by subject key", () => {
    expect(ids(filterSessions(all, { subjectKey: "math" }))).toEqual(["1", "2"]);
    expect(ids(filterSessions(all, { subjectKey: "  MATH " }))).toEqual(["1", "2"]);
  });

  it("filters by an inclusive date range", () => {
    expect(ids(filterSessions(all, { from: "2026-12-10" }))).toEqual(["2", "3", "4"]);
    expect(ids(filterSessions(all, { to: "2026-12-10" }))).toEqual(["1", "2", "3"]);
    expect(ids(filterSessions(all, { from: "2026-12-10", to: "2026-12-10" }))).toEqual(["2", "3"]);
    expect(ids(filterSessions(all, { from: "2026-12-11", to: "2026-12-09" }))).toEqual([]);
  });

  it("searches subject and topic, case-insensitively, as a substring", () => {
    expect(ids(filterSessions(all, { query: "algebra" }))).toEqual(["1", "3"]);
    expect(ids(filterSessions(all, { query: "PHYS" }))).toEqual(["3"]);
    expect(ids(filterSessions(all, { query: "eometr" }))).toEqual(["2"]);
    expect(ids(filterSessions(all, { query: "nothing like this" }))).toEqual([]);
  });

  it("combines every active filter with AND", () => {
    expect(ids(filterSessions(all, { subjectKey: "math", query: "alg", from: "2026-12-05" }))).toEqual([]);
    expect(ids(filterSessions(all, { subjectKey: "math", query: "alg", to: "2026-12-05" }))).toEqual(["1"]);
    expect(ids(filterSessions(all, { query: "algebra", from: "2026-12-05" }))).toEqual(["3"]);
  });

  it("ignores an invalid date filter instead of hiding everything", () => {
    expect(ids(filterSessions(all, { from: "2026-02-30" }))).toHaveLength(4);
  });

  it("does not modify the saved list", () => {
    const copy = structuredClone(all);
    filterSessions(all, { query: "math" });
    expect(all).toEqual(copy);
  });
});

describe("activeFilterCount", () => {
  it("counts the fields in use", () => {
    expect(activeFilterCount({})).toBe(0);
    expect(activeFilterCount({ subjectKey: "", from: "", to: "", query: " " })).toBe(0);
    expect(activeFilterCount({ subjectKey: "math" })).toBe(1);
    expect(activeFilterCount({ subjectKey: "math", from: "2026-12-01", to: "2026-12-10", query: "x" })).toBe(4);
  });
});

describe("groupBySubject and subjectSuggestions", () => {
  const sessions = [
    makeSession({ id: "1", subject: "Math", createdAt: 10, minutes: 30, date: "2026-12-01" }),
    makeSession({ id: "2", subject: "MATH", createdAt: 20, minutes: 20, date: "2026-12-05" }),
    makeSession({ id: "3", subject: "art", createdAt: 5, minutes: 10, date: "2026-12-03" }),
  ];

  it("merges capitalization variants into one group and uses the first spelling", () => {
    const groups = groupBySubject(sessions);
    expect(groups.map((g) => g.subject)).toEqual(["art", "Math"]);
    const math = groups[1];
    expect(math.subjectKey).toBe("math");
    expect(math.totalMinutes).toBe(50);
    expect(math.sessions.map((s) => s.id)).toEqual(["2", "1"]);
  });

  it("suggests each existing subject once, alphabetically", () => {
    expect(subjectSuggestions(sessions)).toEqual(["art", "Math"]);
    expect(subjectSuggestions(sessions, "MA")).toEqual(["Math"]);
    expect(subjectSuggestions(sessions, "zzz")).toEqual([]);
    expect(subjectSuggestions([])).toEqual([]);
  });
});

describe("rolling seven day totals", () => {
  const sessions = [
    makeSession({ id: "today", subject: "A", date: "2026-12-18", minutes: 10 }),
    makeSession({ id: "six", subject: "A", date: "2026-12-12", minutes: 20 }),
    makeSession({ id: "seven", subject: "B", date: "2026-12-11", minutes: 400 }),
    makeSession({ id: "future", subject: "B", date: "2026-12-19", minutes: 300 }),
    makeSession({ id: "mid", subject: "B", date: "2026-12-15", minutes: 40 }),
  ];

  it("includes 6 days ago and excludes 7 days ago and future dates", () => {
    expect(weeklyLoggedMinutes(sessions, TODAY)).toBe(70);
  });

  it("uses the same window for the per subject totals", () => {
    expect(minutesBySubject(sessions, TODAY)).toEqual([
      { subjectKey: "b", subject: "B", minutes: 40 },
      { subjectKey: "a", subject: "A", minutes: 30 },
    ]);
  });

  it("moves with the injected today", () => {
    expect(weeklyLoggedMinutes(sessions, "2026-12-19")).toBe(10 + 40 + 300);
    expect(weeklyLoggedMinutes([], TODAY)).toBe(0);
  });
});

describe("weeklyProgress", () => {
  const state = (minutes: number, goal: number) => ({
    ...createInitialState(),
    weeklyGoalMinutes: goal,
    sessions: [makeSession({ date: TODAY, minutes })],
  });

  it("reports logged, goal, percent and remaining", () => {
    expect(weeklyProgress(state(180, 600), TODAY)).toEqual({
      loggedMinutes: 180,
      goalMinutes: 600,
      percent: 30,
      remainingMinutes: 420,
    });
  });

  it("rounds the percentage", () => {
    expect(weeklyProgress(state(1, 3), TODAY).percent).toBe(33);
    expect(weeklyProgress(state(2, 3), TODAY).percent).toBe(67);
  });

  it("caps percent at 100 and remaining at 0 but never clamps logged time", () => {
    expect(weeklyProgress(state(900, 600), TODAY)).toEqual({
      loggedMinutes: 900,
      goalMinutes: 600,
      percent: 100,
      remainingMinutes: 0,
    });
    expect(weeklyProgress(state(600, 600), TODAY).remainingMinutes).toBe(0);
  });

  it("handles an empty history", () => {
    expect(weeklyProgress(createInitialState(), TODAY)).toEqual({
      loggedMinutes: 0,
      goalMinutes: 600,
      percent: 0,
      remainingMinutes: 600,
    });
  });
});

describe("weakestSubject", () => {
  it("is null with no sessions or none in the window", () => {
    expect(weakestSubject([], TODAY)).toBeNull();
    expect(weakestSubject([makeSession({ date: "2026-12-11" })], TODAY)).toBeNull();
  });

  it("picks the lowest average and reports the lowest single rating, minutes, and last date", () => {
    const sessions = [
      makeSession({ subject: "High", date: "2026-12-18", selfReportedConfidence: 5, minutes: 10 }),
      makeSession({ subject: "Low", date: "2026-12-16", selfReportedConfidence: 1, minutes: 20 }),
      makeSession({ subject: "Low", date: "2026-12-17", selfReportedConfidence: 4, minutes: 25 }),
    ];
    expect(weakestSubject(sessions, TODAY)).toEqual({
      subject: "Low",
      averageConfidence: 2.5,
      lowestRating: 1,
      minutes: 45,
      lastStudiedDate: "2026-12-17",
    });
  });

  it("ignores sessions outside the window", () => {
    const sessions = [
      makeSession({ subject: "Old", date: "2026-12-11", selfReportedConfidence: 1 }),
      makeSession({ subject: "New", date: "2026-12-12", selfReportedConfidence: 4 }),
    ];
    expect(weakestSubject(sessions, TODAY)?.subject).toBe("New");
  });

  it("uses verified confidence over the self rating", () => {
    const sessions = [
      makeSession({ subject: "Verified", date: TODAY, selfReportedConfidence: 5, verifiedConfidence: 1 }),
      makeSession({ subject: "Plain", date: TODAY, selfReportedConfidence: 3 }),
    ];
    const result = weakestSubject(sessions, TODAY);
    expect(result?.subject).toBe("Verified");
    expect(result?.averageConfidence).toBe(1);
  });

  it("groups capitalization variants and shows the first spelling", () => {
    const sessions = [
      makeSession({ subject: "Chem", date: TODAY, selfReportedConfidence: 2, createdAt: 1 }),
      makeSession({ subject: "CHEM", date: TODAY, selfReportedConfidence: 2, createdAt: 2 }),
    ];
    expect(weakestSubject(sessions, TODAY)).toMatchObject({ subject: "Chem", minutes: 60 });
  });

  it("tie-break 1: fewer minutes in the window wins", () => {
    const sessions = [
      makeSession({ subject: "Heavy", date: "2026-12-17", selfReportedConfidence: 2, minutes: 90 }),
      makeSession({ subject: "Light", date: "2026-12-17", selfReportedConfidence: 2, minutes: 30 }),
    ];
    expect(weakestSubject(sessions, TODAY)?.subject).toBe("Light");
    expect(weakestSubject([...sessions].reverse(), TODAY)?.subject).toBe("Light");
  });

  it("tie-break 2: with equal minutes, the older latest session date wins", () => {
    const sessions = [
      makeSession({ subject: "Recent", date: "2026-12-17", selfReportedConfidence: 2, minutes: 30 }),
      makeSession({ subject: "Stale", date: "2026-12-14", selfReportedConfidence: 2, minutes: 30 }),
    ];
    expect(weakestSubject(sessions, TODAY)?.subject).toBe("Stale");
    expect(weakestSubject([...sessions].reverse(), TODAY)?.subject).toBe("Stale");
  });

  it("average ties are exact for equal fractions", () => {
    const sessions = [
      makeSession({ subject: "Three", date: "2026-12-17", selfReportedConfidence: 2, minutes: 10 }),
      makeSession({ subject: "Three", date: "2026-12-17", selfReportedConfidence: 2, minutes: 10 }),
      makeSession({ subject: "Three", date: "2026-12-17", selfReportedConfidence: 3, minutes: 10 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 2, minutes: 5 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 2, minutes: 5 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 3, minutes: 5 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 2, minutes: 5 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 2, minutes: 5 }),
      makeSession({ subject: "Six", date: "2026-12-17", selfReportedConfidence: 3, minutes: 5 }),
    ];
    // Both average 7/3 with 30 minutes and the same last date, so the subject key decides.
    expect(weakestSubject(sessions, TODAY)?.subject).toBe("Six");
  });
});

describe("lastStudiedBySubject and inactiveSubjects", () => {
  it("uses the whole history, not just the window", () => {
    const sessions = [
      makeSession({ subject: "A", date: "2026-01-05" }),
      makeSession({ subject: "A", date: "2026-03-09" }),
      makeSession({ subject: "B", date: "2026-12-18" }),
    ];
    expect(lastStudiedBySubject(sessions)).toEqual([
      { subjectKey: "a", subject: "A", lastStudiedDate: "2026-03-09" },
      { subjectKey: "b", subject: "B", lastStudiedDate: "2026-12-18" },
    ]);
  });

  it("raises no alert at 2 days and an alert at 3 days", () => {
    const two = [makeSession({ subject: "A", date: "2026-12-16" })];
    const three = [makeSession({ subject: "A", date: "2026-12-15" })];
    expect(inactiveSubjects(two, TODAY)).toEqual([]);
    expect(inactiveSubjects(three, TODAY)).toEqual([{ subject: "A", subjectKey: "a", daysInactive: 3 }]);
  });

  it("has no alert for a subject studied today or yesterday", () => {
    expect(inactiveSubjects([makeSession({ date: TODAY })], TODAY)).toEqual([]);
    expect(inactiveSubjects([makeSession({ date: "2026-12-17" })], TODAY)).toEqual([]);
  });

  it("clears the moment a new session brings the gap under 3 days", () => {
    const before = [makeSession({ id: "1", subject: "A", date: "2026-12-10" })];
    expect(inactiveSubjects(before, TODAY)).toHaveLength(1);
    const after = [...before, makeSession({ id: "2", subject: "a", date: "2026-12-16" })];
    expect(inactiveSubjects(after, TODAY)).toEqual([]);
  });

  it("counts from the latest session, lists longest gaps first, and covers every subject", () => {
    const sessions = [
      makeSession({ subject: "Recent", date: "2026-12-14" }),
      makeSession({ subject: "Long", date: "2026-12-01" }),
      makeSession({ subject: "Long", date: "2026-11-01" }),
      makeSession({ subject: "Fresh", date: "2026-12-18" }),
      makeSession({ subject: "Mid", date: "2026-12-10" }),
    ];
    expect(inactiveSubjects(sessions, TODAY).map((i) => [i.subject, i.daysInactive])).toEqual([
      ["Long", 17],
      ["Mid", 8],
      ["Recent", 4],
    ]);
  });

  it("honours a custom threshold and returns nothing for no data", () => {
    const sessions = [makeSession({ subject: "A", date: "2026-12-16" })];
    expect(inactiveSubjects(sessions, TODAY, 2)).toHaveLength(1);
    expect(inactiveSubjects([], TODAY)).toEqual([]);
  });

  it("measures whole calendar days across a year end", () => {
    const sessions = [makeSession({ subject: "A", date: "2026-12-30" })];
    expect(inactiveSubjects(sessions, "2027-01-02")).toEqual([{ subject: "A", subjectKey: "a", daysInactive: 3 }]);
  });
});

describe("examDaysRemaining", () => {
  it("reports days, today, passed, and none", () => {
    expect(examDaysRemaining("2026-12-25", TODAY)).toEqual({ kind: "days", days: 7 });
    expect(examDaysRemaining("2026-12-19", TODAY)).toEqual({ kind: "days", days: 1 });
    expect(examDaysRemaining("2026-12-18", TODAY)).toEqual({ kind: "today", days: 0 });
    expect(examDaysRemaining("2026-12-15", TODAY)).toEqual({ kind: "passed", days: -3 });
    expect(examDaysRemaining(null, TODAY)).toEqual({ kind: "none", days: 0 });
    expect(examDaysRemaining("2026-02-30", TODAY)).toEqual({ kind: "none", days: 0 });
  });

  it("counts across a year end and leap day", () => {
    expect(examDaysRemaining("2027-01-01", "2026-12-31")).toEqual({ kind: "days", days: 1 });
    expect(examDaysRemaining("2028-03-01", "2028-02-28")).toEqual({ kind: "days", days: 2 });
  });
});

describe("planCompletion", () => {
  const plan = (statuses: Array<"planned" | "completed" | "skipped">): AdaptivePlan => ({
    id: "p",
    mode: "standard",
    generatedAt: 1,
    planningStartDate: TODAY,
    planningEndDate: TODAY,
    summary: "s",
    basedOnSessionIds: [],
    items: statuses.map((status, i) => ({
      id: `i${i}`,
      date: TODAY,
      subject: "S",
      topic: "",
      recommendedMinutes: 10,
      method: "rebuild",
      reason: "r",
      status,
      createdAt: 1,
    })),
  });

  it("computes completed, skipped, and a rounded percentage", () => {
    expect(planCompletion(plan(["completed", "planned", "skipped"]))).toEqual({
      total: 3,
      completed: 1,
      skipped: 1,
      percent: 33,
    });
    expect(planCompletion(plan(["completed", "completed", "planned"])).percent).toBe(67);
    expect(planCompletion(plan(["completed"])).percent).toBe(100);
  });

  it("is zero for a missing or empty plan", () => {
    expect(planCompletion(null)).toEqual({ total: 0, completed: 0, skipped: 0, percent: 0 });
    expect(planCompletion(plan([])).percent).toBe(0);
  });
});

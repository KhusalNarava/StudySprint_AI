import { describe, expect, it } from "vitest";
import {
  effectiveConfidence,
  examDaysRemaining,
  filterSessions,
  inactiveSubjects,
  minutesBySubject,
  sortHistory,
  weakestSubject,
  weeklyLoggedMinutes,
  weeklyProgress,
} from "@/lib/selectors";
import { asConfidence, deepFreeze, oracleKey, session, TODAY } from "./support";
import type { StudySession } from "@/lib/types";

function rows(specs: Array<[string, string, string, number, number, number]>): StudySession[] {
  return specs.map(([id, date, subject, minutes, confidence, createdAt]) =>
    session({
      id,
      date,
      subject,
      minutes,
      selfReportedConfidence: asConfidence(confidence),
      createdAt,
      updatedAt: createdAt,
    }),
  );
}

describe("history order", () => {
  it("sorts by date descending, then createdAt descending", () => {
    const sessions = rows([
      ["early-same-day", TODAY, "Math", 20, 3, 1],
      ["later-same-day", TODAY, "Math", 20, 4, 5],
      ["older-day", "2026-12-17", "Math", 20, 3, 9],
    ]);
    deepFreeze(sessions);
    expect(sortHistory(sessions).map((item) => item.id)).toEqual([
      "later-same-day",
      "early-same-day",
      "older-day",
    ]);
    expect(sessions.map((item) => item.id)).toEqual(["early-same-day", "later-same-day", "older-day"]);
  });
});

describe("rolling seven-day totals", () => {
  const sessions = rows([
    ["today", "2026-12-18", "Math", 30, 4, 1],
    ["edge-in", "2026-12-12", "Math", 40, 2, 2],
    ["edge-out", "2026-12-11", "Math", 50, 1, 3],
    ["other", "2026-12-16", "Physics", 15, 5, 4],
  ]);

  it("includes 2026-12-12 and excludes 2026-12-11", () => {
    expect(weeklyLoggedMinutes(sessions, TODAY)).toBe(85);
    expect(minutesBySubject(sessions, TODAY)).toEqual([
      { subjectKey: "math", subject: "Math", minutes: 70 },
      { subjectKey: "physics", subject: "Physics", minutes: 15 },
    ]);
  });

  it("turns 70 of 600 minutes into 12 percent with 530 left, and does not clamp a total past the goal", () => {
    expect(weeklyProgress({ sessions, weeklyGoalMinutes: 600 }, TODAY)).toEqual({
      loggedMinutes: 85,
      goalMinutes: 600,
      percent: 14,
      remainingMinutes: 515,
    });
    const over = rows([["only", TODAY, "Math", 700, 3, 1]]);
    expect(weeklyProgress({ sessions: over, weeklyGoalMinutes: 600 }, TODAY)).toEqual({
      loggedMinutes: 700,
      goalMinutes: 600,
      percent: 100,
      remainingMinutes: 0,
    });
    expect(weeklyProgress({ sessions: [], weeklyGoalMinutes: 600 }, TODAY)).toEqual({
      loggedMinutes: 0,
      goalMinutes: 600,
      percent: 0,
      remainingMinutes: 600,
    });
    const exact = rows([["only", TODAY, "Math", 600, 3, 1]]);
    expect(weeklyProgress({ sessions: exact, weeklyGoalMinutes: 600 }, TODAY).percent).toBe(100);
  });

  it("does not throw when the stored goal is zero", () => {
    const progress = weeklyProgress({ sessions, weeklyGoalMinutes: 0 }, TODAY);
    expect(progress.loggedMinutes).toBe(85);
    expect(progress.remainingMinutes).toBe(0);
    expect(Number.isFinite(progress.percent)).toBe(true);
  });
});

describe("weakest subject", () => {
  it("breaks an average tie by fewer minutes", () => {
    const sessions = rows([
      ["m1", "2026-12-18", "Math", 60, 4, 1],
      ["m2", "2026-12-12", "Math", 60, 2, 2],
      ["p1", "2026-12-17", "Physics", 30, 2, 3],
      ["p2", "2026-12-16", "Physics", 30, 4, 4],
      ["old", "2026-12-01", "Physics", 500, 1, 5],
    ]);
    expect(weakestSubject(sessions, TODAY)).toMatchObject({
      subject: "Physics",
      averageConfidence: 3,
      minutes: 60,
      lastStudiedDate: "2026-12-17",
    });
  });

  it("breaks a remaining tie by the older latest study date", () => {
    const sessions = rows([
      ["bio", "2026-12-15", "Biology", 40, 2, 1],
      ["art", "2026-12-14", "Art", 40, 2, 2],
    ]);
    expect(weakestSubject(sessions, TODAY)).toMatchObject({
      subject: "Art",
      averageConfidence: 2,
      minutes: 40,
      lastStudiedDate: "2026-12-14",
      lowestRating: 2,
    });
  });

  it("is null when every session is seven or more days old", () => {
    const sessions = rows([["old", "2026-12-11", "Math", 40, 1, 1]]);
    expect(weakestSubject(sessions, TODAY)).toBeNull();
    expect(weakestSubject([], TODAY)).toBeNull();
  });

  it("uses verified confidence and does not erase the self rating", () => {
    const physics = session({
      id: "physics",
      date: TODAY,
      subject: "Physics",
      minutes: 10,
      selfReportedConfidence: 5,
      verifiedConfidence: 1,
      createdAt: 1,
    });
    const math = session({
      id: "math",
      date: TODAY,
      subject: "Math",
      minutes: 10,
      selfReportedConfidence: 3,
      createdAt: 2,
    });
    const before = physics.selfReportedConfidence;
    expect(effectiveConfidence(physics)).toBe(1);
    expect(physics.selfReportedConfidence).toBe(before);
    expect(weakestSubject([physics, math], TODAY)).toMatchObject({
      subject: "Physics",
      averageConfidence: 1,
      lowestRating: 1,
      minutes: 10,
    });
  });

  it("keeps the first spelling as the display name", () => {
    const sessions = [
      session({ id: "first", date: TODAY, subject: "Physics", minutes: 10, selfReportedConfidence: 2, createdAt: 1 }),
      session({
        id: "second",
        date: "2026-12-17",
        subject: "PHYSICS",
        minutes: 10,
        selfReportedConfidence: 2,
        createdAt: 2,
      }),
    ];
    expect(sessions[0]?.subjectKey).toBe(sessions[1]?.subjectKey);
    expect(weakestSubject(sessions, TODAY)?.subject).toBe("Physics");
    expect(minutesBySubject(sessions, TODAY)[0]?.subject).toBe("Physics");
  });
});

describe("inactivity", () => {
  it("alerts at 3 days and stays quiet at 2 days", () => {
    const sessions = rows([
      ["physics", "2026-12-15", "Physics", 20, 3, 1],
      ["math", "2026-12-16", "Math", 20, 3, 2],
      ["chem", TODAY, "Chemistry", 20, 3, 3],
    ]);
    expect(inactiveSubjects(sessions, TODAY)).toEqual([
      { subject: "Physics", subjectKey: "physics", daysInactive: 3 },
    ]);
  });

  it("drops the alert when a newer session is inside the last two days", () => {
    const stale = rows([["chem", "2026-12-01", "Chemistry", 20, 2, 1]]);
    expect(inactiveSubjects(stale, TODAY).map((item) => item.subjectKey)).toEqual(["chemistry"]);
    const fresh = [
      ...stale,
      session({ id: "new", date: "2026-12-17", subject: "Chemistry", minutes: 15, selfReportedConfidence: 3, createdAt: 2 }),
    ];
    expect(inactiveSubjects(fresh, TODAY)).toEqual([]);
  });
});

describe("filters", () => {
  const sessions = [
    session({ id: "optics-today", date: TODAY, subject: "Physics", topic: "Optics", minutes: 30, createdAt: 3 }),
    session({ id: "old-physics", date: "2026-12-10", subject: "Physics", topic: "Mechanics", minutes: 30, createdAt: 2 }),
    session({ id: "math-optics", date: TODAY, subject: "Math", topic: "Optics", minutes: 30, createdAt: 1 }),
  ];

  it("combines subject, dates, and search with AND, ignoring case", () => {
    deepFreeze(sessions);
    const matched = filterSessions(sessions, {
      subjectKey: "physics",
      from: "2026-12-12",
      to: TODAY,
      query: "OPTICS",
    });
    expect(matched.map((item) => item.id)).toEqual(["optics-today"]);
    expect(sessions).toHaveLength(3);
  });

  it("includes both ends of the date range", () => {
    const matched = filterSessions(sessions, { from: "2026-12-10", to: "2026-12-10" });
    expect(matched.map((item) => item.id)).toEqual(["old-physics"]);
  });

  it("returns nothing when from is after to", () => {
    expect(filterSessions(sessions, { from: TODAY, to: "2026-12-12" })).toEqual([]);
  });

  it("treats a whitespace-only search as no search", () => {
    expect(filterSessions(sessions, { query: "   " }).map((item) => item.id)).toEqual([
      "optics-today",
      "old-physics",
      "math-optics",
    ]);
    expect(filterSessions(sessions, {}).map((item) => item.id)).toEqual([
      "optics-today",
      "old-physics",
      "math-optics",
    ]);
  });

  it("matches a subject by its display name as well as its key", () => {
    expect(filterSessions(sessions, { subjectKey: "Physics" }).map((item) => item.id).sort()).toEqual([
      "old-physics",
      "optics-today",
    ]);
  });

  it("searches inside subject and topic without caring about case", () => {
    expect(filterSessions(sessions, { query: "phy" }).map((item) => item.id).sort()).toEqual([
      "old-physics",
      "optics-today",
    ]);
    expect(filterSessions(sessions, { query: "tic" }).map((item) => item.id).sort()).toEqual([
      "math-optics",
      "optics-today",
    ]);
  });
});

describe("exam countdown", () => {
  it("counts local days, names today, and goes negative after the exam", () => {
    expect(examDaysRemaining("2026-12-28", TODAY)).toEqual({ kind: "days", days: 10 });
    expect(examDaysRemaining(TODAY, TODAY)).toEqual({ kind: "today", days: 0 });
    expect(examDaysRemaining("2026-12-10", TODAY)).toEqual({ kind: "passed", days: -8 });
    expect(examDaysRemaining(null, TODAY)).toEqual({ kind: "none", days: 0 });
    expect(examDaysRemaining(undefined, TODAY)).toEqual({ kind: "none", days: 0 });
    expect(examDaysRemaining("2026-02-30", TODAY)).toEqual({ kind: "none", days: 0 });
  });
});

describe("grouping key", () => {
  it("puts mixed-case subjects in one bucket", () => {
    const sessions = rows([
      ["a", TODAY, "Physics", 10, 3, 1],
      ["b", TODAY, "physics", 15, 3, 2],
    ]);
    expect(oracleKey("Physics")).toBe("physics");
    expect(minutesBySubject(sessions, TODAY)).toEqual([
      { subjectKey: "physics", subject: "Physics", minutes: 25 },
    ]);
  });
});

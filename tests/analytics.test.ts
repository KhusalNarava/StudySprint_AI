import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  analyticsWindow,
  confidenceTrajectory,
  effortConfidenceMatrix,
  formatAverage,
  revisionFreshness,
  subjectStats,
  trajectoryDirection,
} from "../lib/analytics";
import { addLocalDays, formatLocalDate, todayLocalKey } from "../lib/date";
import type { Confidence, StudySession } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-18";
const ago = (days: number) => addLocalDays(TODAY, -days);

// `count` sessions of one subject, one per day ending `startAgo` days back, with the given
// ratings in order (oldest first) and minutes each.
function series(subject: string, ratings: Confidence[], minutes: number, endAgo = 0): StudySession[] {
  return ratings.map((rating, index) =>
    makeSession({
      subject,
      date: ago(endAgo + ratings.length - 1 - index),
      minutes,
      selfReportedConfidence: rating,
    }),
  );
}

describe("analyticsWindow", () => {
  it("is 30 days by default, inclusive of today", () => {
    expect(analyticsWindow(TODAY)).toEqual({ start: ago(29), end: TODAY, days: 30 });
  });

  it("handles 1 day, 7 days and a custom size", () => {
    expect(analyticsWindow(TODAY, 1)).toEqual({ start: TODAY, end: TODAY, days: 1 });
    expect(analyticsWindow(TODAY, 7).start).toBe(ago(6));
    expect(analyticsWindow(TODAY, 90).start).toBe(ago(89));
  });

  it("coerces a bad size instead of throwing", () => {
    expect(analyticsWindow(TODAY, 0).days).toBe(1);
    expect(analyticsWindow(TODAY, -5).days).toBe(1);
    expect(analyticsWindow(TODAY, 9999).days).toBe(365);
    expect(analyticsWindow(TODAY, 2.5).days).toBe(30);
    expect(analyticsWindow(TODAY, Number.NaN).days).toBe(30);
  });

  it("crosses a year boundary and a leap day correctly", () => {
    expect(analyticsWindow("2027-01-05").start).toBe("2026-12-07");
    expect(analyticsWindow("2024-03-10", 30).start).toBe("2024-02-10");
  });
});

describe("subjectStats", () => {
  it("includes day 29 and excludes day 30", () => {
    const stats = subjectStats(
      [
        makeSession({ subject: "In", date: ago(29), minutes: 10 }),
        makeSession({ subject: "Out", date: ago(30), minutes: 10 }),
        makeSession({ subject: "Future", date: addLocalDays(TODAY, 1), minutes: 10 }),
      ],
      TODAY,
    );
    expect(stats.map((item) => item.subject)).toEqual(["In"]);
  });

  it("sums minutes, counts sessions and averages effective confidence", () => {
    const stats = subjectStats(
      [
        makeSession({ subject: "Math", date: ago(3), minutes: 40, selfReportedConfidence: 2 }),
        makeSession({ subject: "math", date: ago(1), minutes: 20, selfReportedConfidence: 4 }),
        makeSession({ subject: "Art", date: ago(2), minutes: 15, selfReportedConfidence: 5 }),
      ],
      TODAY,
    );
    expect(stats).toHaveLength(2);
    expect(stats[0]).toMatchObject({
      subjectKey: "math",
      subject: "Math",
      minutes: 60,
      sessions: 2,
      averageConfidence: 3,
      lastStudiedDate: ago(1),
      latestEffectiveConfidence: 4,
    });
    expect(stats[1]).toMatchObject({ subject: "Art", minutes: 15, sessions: 1 });
  });

  it("uses verifiedConfidence in place of the self rating", () => {
    const stats = subjectStats(
      [
        makeSession({ subject: "Audit", date: ago(2), selfReportedConfidence: 5, verifiedConfidence: 2 }),
        makeSession({ subject: "Audit", date: ago(1), selfReportedConfidence: 4 }),
      ],
      TODAY,
    );
    expect(stats[0]?.averageConfidence).toBe(3);
    expect(stats[0]?.latestEffectiveConfidence).toBe(4);
  });

  it("picks the latest rating by date, then createdAt", () => {
    const stats = subjectStats(
      [
        makeSession({ subject: "Tie", date: ago(1), selfReportedConfidence: 5, createdAt: 200 }),
        makeSession({ subject: "Tie", date: ago(1), selfReportedConfidence: 2, createdAt: 100 }),
        makeSession({ subject: "Tie", date: ago(4), selfReportedConfidence: 1, createdAt: 900 }),
      ],
      TODAY,
    );
    expect(stats[0]?.latestEffectiveConfidence).toBe(5);
  });

  it("keeps the first spelling as the display name, even if it is outside the window", () => {
    const stats = subjectStats(
      [
        makeSession({ subject: "Chem", date: ago(100), createdAt: 1 }),
        makeSession({ subject: "CHEM", date: ago(2), createdAt: 2 }),
      ],
      TODAY,
    );
    expect(stats[0]?.subject).toBe("Chem");
  });

  it("returns an empty list for no data or an invalid today", () => {
    expect(subjectStats([], TODAY)).toEqual([]);
    expect(subjectStats([makeSession()], "bad")).toEqual([]);
  });

  it("respects a custom window size", () => {
    const sessions = [makeSession({ subject: "A", date: ago(10) }), makeSession({ subject: "B", date: ago(2) })];
    expect(subjectStats(sessions, TODAY, 7).map((item) => item.subject)).toEqual(["B"]);
    expect(subjectStats(sessions, TODAY, 11).map((item) => item.subject).sort()).toEqual(["A", "B"]);
  });

  it("does not change a frozen input", () => {
    const sessions = deepFreeze([makeSession({ date: ago(1) }), makeSession({ date: ago(2) })]);
    expect(() => subjectStats(sessions, TODAY)).not.toThrow();
  });
});

describe("formatAverage", () => {
  it("shows at most two decimals and no trailing zeros", () => {
    expect(formatAverage(3)).toBe("3");
    expect(formatAverage(2.5)).toBe("2.5");
    expect(formatAverage(2.25)).toBe("2.25");
    expect(formatAverage(13 / 3)).toBe("4.33");
  });
});

describe("effortConfidenceMatrix", () => {
  // Two sessions per subject so each qualifies. Minutes are split across the two sessions.
  function subject(name: string, ratings: [Confidence, Confidence], totalMinutes: number): StudySession[] {
    return [
      makeSession({ subject: name, date: ago(2), minutes: totalMinutes / 2, selfReportedConfidence: ratings[0] }),
      makeSession({ subject: name, date: ago(1), minutes: totalMinutes / 2, selfReportedConfidence: ratings[1] }),
    ];
  }
  const quadrantOf = (sessions: StudySession[], key: string) =>
    effortConfidenceMatrix(sessions, TODAY).subjects.find((item) => item.subjectKey === key)?.quadrant;

  it("classifies all four quadrants plus developing", () => {
    const sessions = [
      ...subject("Trap", [2, 2], 200),
      ...subject("Neglect", [1, 2], 40),
      ...subject("Strong", [4, 5], 220),
      ...subject("Efficient", [4, 4], 20),
      ...subject("Middle", [3, 3], 180),
    ];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    expect(matrix.medianMinutes).toBe(180);
    expect(quadrantOf(sessions, "trap")).toBe("effort_trap");
    expect(quadrantOf(sessions, "neglect")).toBe("neglected_risk");
    expect(quadrantOf(sessions, "strong")).toBe("stronghold");
    expect(quadrantOf(sessions, "efficient")).toBe("high_efficiency");
    expect(quadrantOf(sessions, "middle")).toBe("developing");
    expect(matrix.subjects.find((item) => item.subjectKey === "middle")?.reason).toBe("middle_confidence");
    expect(matrix.subjects.find((item) => item.subjectKey === "trap")?.reason).toBe("high_effort_low_confidence");
  });

  it("treats an average of exactly 2.5 as low and 3.5 as high", () => {
    const sessions = [...subject("Low", [2, 3], 100), ...subject("High", [3, 4], 100)];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    expect(matrix.subjects.find((item) => item.subjectKey === "low")?.averageConfidence).toBe(2.5);
    expect(quadrantOf(sessions, "low")).toBe("effort_trap"); // 100 >= median 100
    expect(quadrantOf(sessions, "high")).toBe("stronghold");
  });

  it("treats just inside the middle band as developing", () => {
    const sessions = [
      ...[2, 3, 3, 3].map((rating) => makeSession({ subject: "Above Low", date: ago(1), selfReportedConfidence: rating as Confidence })),
      ...[3, 3, 4, 3].map((rating) => makeSession({ subject: "Below High", date: ago(1), selfReportedConfidence: rating as Confidence })),
    ];
    expect(quadrantOf(sessions, "above low")).toBe("developing"); // 2.75
    expect(quadrantOf(sessions, "below high")).toBe("developing"); // 3.25
  });

  it("counts a subject at exactly the median as high effort (ties)", () => {
    const sessions = [...subject("A", [1, 1], 100), ...subject("B", [1, 1], 100), ...subject("C", [1, 1], 100)];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    expect(matrix.medianMinutes).toBe(100);
    expect(matrix.subjects.every((item) => item.quadrant === "effort_trap")).toBe(true);
  });

  it("uses the middle value for an odd count and the average of the middle two for an even count", () => {
    const odd = effortConfidenceMatrix([...subject("A", [1, 1], 10), ...subject("B", [1, 1], 30), ...subject("C", [1, 1], 90)], TODAY);
    expect(odd.medianMinutes).toBe(30);
    const even = effortConfidenceMatrix(
      [...subject("A", [1, 1], 10), ...subject("B", [1, 1], 30), ...subject("C", [1, 1], 50), ...subject("D", [1, 1], 90)],
      TODAY,
    );
    expect(even.medianMinutes).toBe(40);
    expect(even.subjects.filter((item) => item.quadrant === "effort_trap").map((item) => item.subjectKey)).toEqual(["d", "c"]);
    expect(even.subjects.filter((item) => item.quadrant === "neglected_risk").map((item) => item.subjectKey)).toEqual(["b", "a"]);
  });

  it("returns developing / not_enough_data for a single subject", () => {
    const matrix = effortConfidenceMatrix(subject("Solo", [1, 1], 100), TODAY);
    expect(matrix.subjects).toHaveLength(1);
    expect(matrix.subjects[0]).toMatchObject({ quadrant: "developing", reason: "not_enough_data" });
  });

  it("needs two subjects that each have two sessions", () => {
    const sessions = [...subject("Full", [1, 1], 100), makeSession({ subject: "Thin", date: ago(1), selfReportedConfidence: 5 })];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    expect(matrix.subjects.every((item) => item.reason === "not_enough_data")).toBe(true);
  });

  it("marks a one-session subject as not enough data while others are classified", () => {
    const sessions = [
      ...subject("A", [1, 1], 100),
      ...subject("B", [5, 5], 50),
      makeSession({ subject: "Thin", date: ago(1), minutes: 500, selfReportedConfidence: 1 }),
    ];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    const thin = matrix.subjects.find((item) => item.subjectKey === "thin");
    expect(thin).toMatchObject({ quadrant: "developing", reason: "not_enough_data" });
    // The median covers every subject with data (50, 100, 500), so it is 100.
    expect(matrix.medianMinutes).toBe(100);
    expect(quadrantOf(sessions, "a")).toBe("effort_trap");
    expect(quadrantOf(sessions, "b")).toBe("high_efficiency");
  });

  it("exposes the thresholds for the UI and handles no data", () => {
    const empty = effortConfidenceMatrix([], TODAY);
    expect(empty).toMatchObject({
      subjects: [],
      medianMinutes: 0,
      lowThreshold: 2.5,
      highThreshold: 3.5,
      minSessionsPerSubject: 2,
      minSubjects: 2,
    });
  });

  it("uses verified confidence and only the window", () => {
    const sessions = [
      ...subject("Audited", [5, 5], 100).map((session) => ({ ...session, verifiedConfidence: 1 as Confidence })),
      ...subject("Other", [4, 4], 100),
      makeSession({ subject: "Other", date: ago(40), selfReportedConfidence: 1, minutes: 9999 }),
    ];
    const matrix = effortConfidenceMatrix(sessions, TODAY);
    expect(matrix.subjects.find((item) => item.subjectKey === "audited")?.averageConfidence).toBe(1);
    expect(matrix.subjects.find((item) => item.subjectKey === "other")?.minutes).toBe(100);
  });
});

describe("revisionFreshness", () => {
  const one = (confidence: Confidence, daysAgo: number) =>
    revisionFreshness([makeSession({ subject: "Fresh", date: ago(daysAgo), selfReportedConfidence: confidence })], TODAY)[0];

  it("is 100 on the day studied, whatever the confidence", () => {
    for (const confidence of [1, 2, 3, 4, 5] as Confidence[]) {
      expect(one(confidence, 0)?.freshness).toBe(100);
    }
  });

  it("is 50 at exactly the half-life (2 + 2 * confidence days)", () => {
    expect(one(1, 4)?.freshness).toBe(50);
    expect(one(3, 8)?.freshness).toBe(50);
    expect(one(5, 12)?.freshness).toBe(50);
  });

  it("is 25 after two half-lives", () => {
    expect(one(3, 16)?.freshness).toBe(25);
  });

  it("reports daysSince, the latest confidence and the last date", () => {
    expect(one(4, 5)).toMatchObject({
      daysSince: 5,
      latestEffectiveConfidence: 4,
      lastStudiedDate: ago(5),
      subject: "Fresh",
    });
  });

  it("decays slower at higher confidence", () => {
    expect(one(5, 6)?.freshness ?? 0).toBeGreaterThan(one(1, 6)?.freshness ?? 100);
  });

  it("never rises as days pass, stays an integer, and stays within 0 and 100", () => {
    let previous = 101;
    for (let days = 0; days <= 400; days += 1) {
      const value = one(3, days)?.freshness ?? -1;
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
      expect(value).toBeLessThanOrEqual(previous);
      previous = value;
    }
    expect(one(1, 2000)?.freshness).toBe(0);
  });

  it("treats a future-dated session as 0 days ago", () => {
    const result = revisionFreshness([makeSession({ subject: "Ahead", date: addLocalDays(TODAY, 3) })], TODAY)[0];
    expect(result?.daysSince).toBe(0);
    expect(result?.freshness).toBe(100);
  });

  it("uses the latest session's confidence, with verified over self-reported", () => {
    const result = revisionFreshness(
      [
        makeSession({ subject: "Mixed", date: ago(10), selfReportedConfidence: 5 }),
        makeSession({ subject: "Mixed", date: ago(4), selfReportedConfidence: 5, verifiedConfidence: 1 }),
      ],
      TODAY,
    )[0];
    expect(result?.latestEffectiveConfidence).toBe(1);
    expect(result?.freshness).toBe(50); // half-life 4 days, 4 days ago
  });

  it("uses all history, not only the analytics window", () => {
    const result = revisionFreshness([makeSession({ subject: "Ancient", date: ago(300) })], TODAY);
    expect(result).toHaveLength(1);
    expect(result[0]?.daysSince).toBe(300);
  });

  it("sorts the lowest freshness first and skips subjects with no sessions", () => {
    const result = revisionFreshness(
      [
        makeSession({ subject: "Fresh Now", date: ago(0) }),
        makeSession({ subject: "Stale", date: ago(30) }),
        makeSession({ subject: "Middle", date: ago(8) }),
      ],
      TODAY,
    );
    expect(result.map((item) => item.subject)).toEqual(["Stale", "Middle", "Fresh Now"]);
    expect(revisionFreshness([], TODAY)).toEqual([]);
    expect(revisionFreshness([makeSession()], "bad")).toEqual([]);
  });
});

describe("confidenceTrajectory", () => {
  const only = (sessions: StudySession[]) => confidenceTrajectory(sessions, TODAY)[0];

  it("shows building_baseline at 5 sessions and a trend at 6", () => {
    const five = only(series("Trend", [2, 2, 2, 3, 3], 30));
    expect(five).toEqual({
      status: "building_baseline",
      subjectKey: "trend",
      subject: "Trend",
      sessionsHave: 5,
      sessionsNeeded: 6,
    });
    const six = only(series("Trend", [2, 2, 2, 3, 3, 3], 30));
    expect(six?.status).toBe("ready");
  });

  it("compares the latest 3 with the 3 before them", () => {
    const result = only(series("Up", [2, 2, 2, 3, 3, 3], 30));
    expect(result).toMatchObject({ status: "ready", recentAverage: 3, previousAverage: 2, delta: 1, direction: "improving" });
    expect(only(series("Down", [4, 4, 4, 2, 2, 2], 30))).toMatchObject({ delta: -2, direction: "declining" });
    expect(only(series("Same", [3, 3, 3, 3, 3, 3], 30))).toMatchObject({ delta: 0, direction: "flat" });
  });

  it("looks only at the latest six sessions", () => {
    const result = only(series("Long", [1, 5, 2, 2, 2, 3, 3, 3], 30));
    expect(result).toMatchObject({ status: "ready", sessionsHave: 8, delta: 1 });
  });

  it("orders by date then createdAt, whatever the input order", () => {
    const ordered = series("Order", [2, 2, 2, 4, 4, 4], 30);
    const shuffled = [ordered[4], ordered[0], ordered[5], ordered[2], ordered[1], ordered[3]] as StudySession[];
    expect(only(shuffled)).toMatchObject({ delta: 2, direction: "improving" });
  });

  it("breaks a same-date tie with createdAt", () => {
    const sessions = [
      ...[2, 2, 2, 2, 2].map((rating, index) =>
        makeSession({ subject: "Same Day", date: ago(10 - index), selfReportedConfidence: rating as Confidence }),
      ),
      makeSession({ subject: "Same Day", date: ago(6), selfReportedConfidence: 5, createdAt: 9_000_000 }),
    ];
    // Five 2s, then a 5 on the same date as the fifth 2 but created later: latest 3 = [2, 2, 5].
    expect(only(sessions)).toMatchObject({ recentAverage: 3, previousAverage: 2, direction: "improving" });
  });

  it("flags a small positive step (one rating of 1 across three sessions = 0.33) as improving", () => {
    const result = only(series("Small", [3, 3, 3, 3, 3, 4], 30));
    expect(result).toMatchObject({ status: "ready", direction: "improving" });
    if (result?.status === "ready") expect(result.delta).toBeCloseTo(1 / 3, 10);
  });

  it("uses verifiedConfidence over the self rating", () => {
    const sessions = series("Verified", [3, 3, 3, 3, 3, 3], 30).map((session, index) =>
      index >= 3 ? { ...session, verifiedConfidence: 5 as Confidence } : session,
    );
    expect(only(sessions)).toMatchObject({ delta: 2, direction: "improving" });
  });

  it("counts only sessions inside the window", () => {
    const sessions = [
      ...series("Edge", [3, 3, 3, 3, 3], 30),
      makeSession({ subject: "Edge", date: ago(30), selfReportedConfidence: 1 }),
    ];
    expect(only(sessions)).toMatchObject({ status: "building_baseline", sessionsHave: 5 });
    const inside = [...series("Edge", [3, 3, 3, 3, 3], 30), makeSession({ subject: "Edge", date: ago(29), selfReportedConfidence: 1 })];
    expect(only(inside)?.status).toBe("ready");
  });

  it("reports each subject separately, ordered by key", () => {
    const result = confidenceTrajectory(
      [...series("Beta", [1, 1, 1, 2, 2, 2], 10), ...series("Alpha", [3, 3], 10)],
      TODAY,
    );
    expect(result.map((item) => [item.subjectKey, item.status])).toEqual([
      ["alpha", "building_baseline"],
      ["beta", "ready"],
    ]);
  });

  it("returns an empty list with no data", () => {
    expect(confidenceTrajectory([], TODAY)).toEqual([]);
  });
});

describe("trajectoryDirection (threshold 0.25, compared with a tolerance of 1e-9)", () => {
  // With 3 whole-number ratings per group a delta is a multiple of 1/3, so exactly 0.25 cannot
  // come from stored data. The function is still tested on the boundary values directly.
  it("is improving at exactly 0.25 and declining at exactly -0.25", () => {
    expect(trajectoryDirection(0.25)).toBe("improving");
    expect(trajectoryDirection(-0.25)).toBe("declining");
  });

  it("is flat just inside the band", () => {
    expect(trajectoryDirection(0.2499)).toBe("flat");
    expect(trajectoryDirection(-0.2499)).toBe("flat");
    expect(trajectoryDirection(0)).toBe("flat");
  });

  it("is not fooled by floating point noise at the boundary", () => {
    expect(0.35 - 0.1).not.toBe(0.25); // 0.24999999999999997
    expect(trajectoryDirection(0.35 - 0.1)).toBe("improving");
    expect(trajectoryDirection(0.1 - 0.35)).toBe("declining");
  });
});

const ZONES = ["America/Los_Angeles", "Asia/Kolkata", "Pacific/Auckland", "Pacific/Kiritimati"];

describe.each(ZONES)("analytics under TZ=%s", (zone) => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it("gives the same window, stats and freshness near midnight", () => {
    const lateEvening = formatLocalDate(new Date(2026, 11, 18, 23, 59, 59));
    expect(lateEvening).toBe("2026-12-18");
    expect(todayLocalKey(new Date(2026, 11, 18, 0, 0, 1))).toBe("2026-12-18");
    expect(analyticsWindow(lateEvening)).toEqual({ start: "2026-11-19", end: "2026-12-18", days: 30 });

    const sessions = [
      makeSession({ subject: "Zone", date: "2026-11-19", minutes: 10 }),
      makeSession({ subject: "Zone Out", date: "2026-11-18", minutes: 10 }),
    ];
    expect(subjectStats(sessions, lateEvening).map((item) => item.subject)).toEqual(["Zone"]);
    expect(revisionFreshness([makeSession({ subject: "Zone", date: "2026-12-14", selfReportedConfidence: 1 })], lateEvening)[0]?.freshness).toBe(50);
  });

  it("is not shifted by a daylight-saving change inside the window", () => {
    // US spring change 2026-03-08, EU 2026-03-29, southern autumn 2026-04-05.
    expect(analyticsWindow("2026-03-30").start).toBe("2026-03-01");
    const sessions = [makeSession({ subject: "Dst", date: "2026-03-01" }), makeSession({ subject: "Dst Out", date: "2026-02-28" })];
    expect(subjectStats(sessions, "2026-03-30").map((item) => item.subject)).toEqual(["Dst"]);
    expect(revisionFreshness([makeSession({ subject: "Dst", date: "2026-03-01", selfReportedConfidence: 1 })], "2026-03-05")[0]?.freshness).toBe(50);
  });
});

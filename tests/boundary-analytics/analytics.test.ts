// Analytics against TRD 6.5-6.7, PRD 9.1-9.3, SPEC 6.2, CONFLICT_LOG row 14.
import { afterEach, describe, expect, it } from "vitest";
import {
  analyticsWindow,
  confidenceTrajectory,
  effortConfidenceMatrix,
  revisionFreshness,
  sessionsInAnalyticsWindow,
  trajectoryDirection,
} from "../../lib/analytics";
import { buildSampleSessions } from "../../lib/sample-data";
import type { Confidence, StudySession } from "../../lib/types";
import {
  TODAY,
  freshDiffs,
  freshnessNumber,
  makeSession,
  matrixDiffs,
  shiftDays,
  trajectoryDiffs,
  type FreshView,
  type MatrixView,
  type TrajectoryView,
} from "./oracle";

const savedTz = process.env.TZ;

afterEach(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

function conf(value: number): Confidence {
  return value as Confidence;
}

function row(subject: string, date: string, minutes: number, confidence: number, createdAt: number, verified?: number): StudySession {
  return makeSession({
    subject,
    date,
    minutes,
    selfReportedConfidence: conf(confidence),
    createdAt,
    id: `${subject}-${createdAt}`,
    ...(verified !== undefined ? { verifiedConfidence: conf(verified) } : {}),
  });
}

function matrixOf(sessions: StudySession[], days = 30, today = TODAY) {
  const matrix = effortConfidenceMatrix(sessions, today, days);
  const subjects: MatrixView[] = matrix.subjects.map((subject) => ({
    subjectKey: subject.subjectKey,
    quadrant: subject.quadrant,
    reason: subject.reason,
    minutes: subject.minutes,
    sessions: subject.sessions,
    averageConfidence: subject.averageConfidence,
  }));
  expect(matrixDiffs(matrix.medianMinutes, subjects, sessions, today, days)).toEqual([]);
  return matrix;
}

function freshOf(sessions: StudySession[], today = TODAY): FreshView[] {
  return revisionFreshness(sessions, today).map((item) => ({
    subjectKey: item.subjectKey,
    subject: item.subject,
    freshness: item.freshness,
    daysSince: item.daysSince,
    latestEffectiveConfidence: item.latestEffectiveConfidence,
  }));
}

function trendOf(sessions: StudySession[], days = 30, today = TODAY): TrajectoryView[] {
  return confidenceTrajectory(sessions, today, days).map((item) =>
    item.status === "building_baseline"
      ? {
          subjectKey: item.subjectKey,
          status: item.status,
          sessionsHave: item.sessionsHave,
          sessionsNeeded: item.sessionsNeeded,
        }
      : {
          subjectKey: item.subjectKey,
          status: item.status,
          sessionsHave: item.sessionsHave,
          recentAverage: item.recentAverage,
          previousAverage: item.previousAverage,
          delta: item.delta,
          direction: item.direction,
        },
  );
}

describe("analytics window edges", () => {
  it("day 29 is inside the default 30 day window and day 30 is outside", () => {
    expect(shiftDays(TODAY, -29)).toBe("2026-11-19");
    expect(shiftDays(TODAY, -30)).toBe("2026-11-18");
    expect(analyticsWindow(TODAY, 30)).toEqual({ start: "2026-11-19", end: TODAY, days: 30 });
    const inside = row("Zorblax", "2026-11-19", 40, 3, 1);
    const outside = row("Zorblax", "2026-11-18", 80, 3, 2);
    const kept = sessionsInAnalyticsWindow([inside, outside], TODAY, 30);
    expect(kept.map((session) => session.date)).toEqual(["2026-11-19"]);
    expect(matrixOf([inside, outside]).subjects[0]?.minutes).toBe(40);
  });

  it("custom windows keep their own edges, including a 1 day window", () => {
    expect(analyticsWindow(TODAY, 1)).toEqual({ start: TODAY, end: TODAY, days: 1 });
    expect(analyticsWindow(TODAY, 7)).toEqual({ start: "2026-12-12", end: TODAY, days: 7 });
    expect(analyticsWindow("2026-01-15", 30)).toEqual({ start: "2025-12-17", end: "2026-01-15", days: 30 });
    const today = row("Zorblax", TODAY, 15, 3, 1);
    const yesterday = row("Zorblax", shiftDays(TODAY, -1), 50, 3, 2);
    expect(sessionsInAnalyticsWindow([today, yesterday], TODAY, 1).map((session) => session.minutes)).toEqual([15]);
    expect(sessionsInAnalyticsWindow([today, yesterday], TODAY, 14)).toHaveLength(2);
  });
});

describe("effort vs confidence matrix", () => {
  it("one subject stays developing even with many sessions", () => {
    const sessions = [1, 2, 3, 4].map((index) => row("Zorblax", TODAY, 30, 1, index));
    const matrix = matrixOf(sessions);
    expect(matrix.subjects[0]?.quadrant).toBe("developing");
    expect(matrix.subjects[0]?.reason).toBe("not_enough_data");
  });

  it("two subjects are classified, and a lone one-session subject is not", () => {
    const sessions = [
      row("Trap", TODAY, 100, 1, 1),
      row("Trap", shiftDays(TODAY, -1), 100, 1, 2),
      row("Easy", TODAY, 10, 5, 3),
      row("Easy", shiftDays(TODAY, -1), 10, 5, 4),
      row("Once", TODAY, 1000, 3, 5),
    ];
    const matrix = matrixOf(sessions);
    const byKey = new Map(matrix.subjects.map((subject) => [subject.subjectKey, subject]));
    expect(byKey.get("trap")?.quadrant).toBe("effort_trap");
    expect(byKey.get("easy")?.quadrant).toBe("high_efficiency");
    expect(byKey.get("once")?.reason).toBe("not_enough_data");
  });

  it("a one-session subject still moves the median", () => {
    const sessions = [
      row("Alpha", TODAY, 5, 1, 1),
      row("Alpha", TODAY, 5, 1, 2),
      row("Beta", TODAY, 7, 5, 3),
      row("Beta", TODAY, 7, 5, 4),
      row("Pull", TODAY, 1, 3, 5),
    ];
    const matrix = matrixOf(sessions);
    expect(matrix.medianMinutes).toBe(10);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "alpha")?.quadrant).toBe("effort_trap");
  });

  it("odd median is the middle value and the middle subject is high effort", () => {
    const sessions = [
      row("Low", TODAY, 5, 1, 1),
      row("Low", TODAY, 5, 1, 2),
      row("Mid", TODAY, 20, 5, 3),
      row("Mid", TODAY, 20, 5, 4),
      row("High", TODAY, 50, 1, 5),
      row("High", TODAY, 50, 1, 6),
    ];
    const matrix = matrixOf(sessions);
    expect(matrix.medianMinutes).toBe(40);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "low")?.quadrant).toBe("neglected_risk");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "mid")?.quadrant).toBe("stronghold");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "high")?.quadrant).toBe("effort_trap");
  });

  it("even median uses the average of the two middle values", () => {
    const sessions = [
      row("A", TODAY, 5, 1, 1),
      row("A", TODAY, 5, 1, 2),
      row("B", TODAY, 10, 1, 3),
      row("B", TODAY, 10, 1, 4),
      row("C", TODAY, 15, 5, 5),
      row("C", TODAY, 15, 5, 6),
      row("D", TODAY, 20, 5, 7),
      row("D", TODAY, 20, 5, 8),
    ];
    const matrix = matrixOf(sessions);
    expect(matrix.medianMinutes).toBe(25);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "b")?.quadrant).toBe("neglected_risk");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "c")?.quadrant).toBe("stronghold");
  });

  it("a tie on the median is high effort for both subjects", () => {
    const sessions = [
      row("Trap", TODAY, 20, 2, 1),
      row("Trap", TODAY, 20, 2, 2),
      row("Hold", TODAY, 20, 5, 3),
      row("Hold", TODAY, 20, 5, 4),
    ];
    const matrix = matrixOf(sessions);
    expect(matrix.medianMinutes).toBe(40);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "trap")?.quadrant).toBe("effort_trap");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "hold")?.quadrant).toBe("stronghold");
  });

  it("2.5 is low and 3.5 is high", () => {
    const sessions = [
      row("Edge", TODAY, 100, 2, 1),
      row("Edge", TODAY, 100, 3, 2),
      row("High", TODAY, 10, 5, 3),
      row("High", TODAY, 10, 5, 4),
    ];
    expect(matrixOf(sessions).subjects.find((subject) => subject.subjectKey === "edge")?.quadrant).toBe("effort_trap");
    const high = [
      row("Edge", TODAY, 100, 3, 1),
      row("Edge", TODAY, 100, 4, 2),
      row("Slim", TODAY, 10, 5, 3),
      row("Slim", TODAY, 10, 5, 4),
    ];
    const matrix = matrixOf(high);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "edge")?.quadrant).toBe("stronghold");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "slim")?.quadrant).toBe("high_efficiency");
  });

  it("2.51 and 3.49 stay in the middle", () => {
    const lowish = [
      ...Array.from({ length: 49 }, (_, index) => row("Edge", TODAY, 2, 2, index + 1)),
      ...Array.from({ length: 51 }, (_, index) => row("Edge", TODAY, 2, 3, index + 100)),
      row("Other", TODAY, 5, 5, 300),
      row("Other", TODAY, 5, 5, 301),
    ];
    const lowMatrix = matrixOf(lowish);
    const edge = lowMatrix.subjects.find((subject) => subject.subjectKey === "edge");
    expect(edge?.averageConfidence).toBeCloseTo(2.51, 5);
    expect(edge?.quadrant).toBe("developing");
    expect(edge?.reason).toBe("middle_confidence");

    const highish = [
      ...Array.from({ length: 51 }, (_, index) => row("Edge", TODAY, 2, 3, index + 1)),
      ...Array.from({ length: 49 }, (_, index) => row("Edge", TODAY, 2, 4, index + 100)),
      row("Other", TODAY, 5, 1, 300),
      row("Other", TODAY, 5, 1, 301),
    ];
    const highEdge = matrixOf(highish).subjects.find((subject) => subject.subjectKey === "edge");
    expect(highEdge?.averageConfidence).toBeCloseTo(3.49, 5);
    expect(highEdge?.reason).toBe("middle_confidence");
  });

  it("verified confidence overrides the self rating", () => {
    const sessions = [
      row("Trap", TODAY, 80, 5, 1, 1),
      row("Trap", TODAY, 80, 5, 2, 1),
      row("Easy", TODAY, 10, 1, 3, 5),
      row("Easy", TODAY, 10, 1, 4, 5),
    ];
    const matrix = matrixOf(sessions);
    expect(matrix.subjects.find((subject) => subject.subjectKey === "trap")?.quadrant).toBe("effort_trap");
    expect(matrix.subjects.find((subject) => subject.subjectKey === "easy")?.quadrant).toBe("high_efficiency");
  });
});

describe("revision freshness", () => {
  it("is 100 at 0 days and 50 at the half life", () => {
    for (const confidence of [1, 2, 3, 4, 5]) {
      expect(freshnessNumber(0, confidence)).toBe(100);
      const half = 2 + 2 * confidence;
      expect(freshnessNumber(half, confidence)).toBe(50);
      const sessions = [row("Zorblax", shiftDays(TODAY, -half), 30, confidence, 1)];
      expect(freshDiffs(freshOf(sessions), sessions, TODAY)).toEqual([]);
      expect(freshOf(sessions)[0]?.freshness).toBe(50);
    }
    expect(freshOf([row("Zorblax", TODAY, 30, 1, 1)])[0]?.freshness).toBe(100);
  });

  it("matches the formula at 5 days / confidence 3, 8 days / 2, and 1 day / 5", () => {
    expect(freshnessNumber(5, 3)).toBe(65);
    expect(freshnessNumber(8, 2)).toBe(40);
    expect(freshnessNumber(1, 5)).toBe(94);
    const sessions = [
      row("Chem", shiftDays(TODAY, -5), 30, 3, 1),
      row("Hist", shiftDays(TODAY, -8), 30, 2, 2),
      row("Lit", shiftDays(TODAY, -1), 30, 5, 3),
    ];
    expect(freshDiffs(freshOf(sessions), sessions, TODAY)).toEqual([]);
  });

  it("decays monotonically, clamps a huge gap, and stays finite", () => {
    let previous = 101;
    for (let ago = 0; ago <= 40; ago += 1) {
      const sessions = [row("Zorblax", shiftDays(TODAY, -ago), 20, 2, 1)];
      const score = freshOf(sessions)[0]?.freshness ?? NaN;
      expect(score).toBe(freshnessNumber(ago, 2));
      expect(score).toBeLessThanOrEqual(previous);
      expect(Number.isFinite(score)).toBe(true);
      previous = score;
    }
    const huge = [row("Zorblax", shiftDays(TODAY, -5000), 20, 1, 1)];
    const score = freshOf(huge)[0];
    expect(score?.freshness).toBe(0);
    expect(Number.isNaN(score?.freshness)).toBe(false);
  });

  it("uses the latest effective confidence, including same-day createdAt order", () => {
    const older = row("Zorblax", shiftDays(TODAY, -4), 20, 5, 1);
    const newer = row("Zorblax", TODAY, 20, 1, 2);
    expect(freshOf([older, newer])[0]?.latestEffectiveConfidence).toBe(1);
    expect(freshOf([older, newer])[0]?.freshness).toBe(100);
    const sameDay = [row("Zorblax", shiftDays(TODAY, -4), 20, 5, 1), row("Zorblax", shiftDays(TODAY, -4), 20, 5, 2, 1)];
    expect(freshOf(sameDay)[0]?.freshness).toBe(50);
    expect(freshOf(sameDay)[0]?.latestEffectiveConfidence).toBe(1);
  });

  it("a future session does not produce NaN or a score above 100", () => {
    const sessions = [row("Zorblax", shiftDays(TODAY, 3), 20, 2, 1)];
    expect(() => revisionFreshness(sessions, TODAY)).not.toThrow();
    const score = freshOf(sessions)[0];
    expect(score?.freshness).toBe(100);
    expect(score?.daysSince).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(score?.freshness)).toBe(true);
  });
});

describe("confidence trajectory", () => {
  it("direction thresholds sit at 0.25 and -0.25", () => {
    expect(trajectoryDirection(0.25)).toBe("improving");
    expect(trajectoryDirection(0.249)).toBe("flat");
    expect(trajectoryDirection(0)).toBe("flat");
    expect(trajectoryDirection(-0.249)).toBe("flat");
    expect(trajectoryDirection(-0.25)).toBe("declining");
    expect(trajectoryDirection(1 / 3)).toBe("improving");
  });

  it("5 sessions stay a baseline and 6 sessions get a direction", () => {
    const five = [1, 2, 3, 4, 5].map((index) => row("Zorblax", shiftDays(TODAY, -index), 20, 3, index));
    expect(trajectoryDiffs(trendOf(five), five, TODAY, 30)).toEqual([]);
    expect(trendOf(five)[0]?.status).toBe("building_baseline");
    expect(trendOf(five)[0]?.sessionsHave).toBe(5);
    const six = [...five, row("Zorblax", TODAY, 20, 5, 6)];
    expect(trajectoryDiffs(trendOf(six), six, TODAY, 30)).toEqual([]);
    expect(trendOf(six)[0]?.status).toBe("ready");
  });

  it("improving, flat, and declining use the latest three against the three before", () => {
    const build = (scores: number[]) => scores.map((score, index) => row("Zorblax", shiftDays(TODAY, -(5 - index)), 15, score, index + 1));
    expect(trendOf(build([1, 1, 1, 5, 5, 5]))[0]?.direction).toBe("improving");
    expect(trendOf(build([3, 3, 3, 3, 3, 3]))[0]?.direction).toBe("flat");
    expect(trendOf(build([5, 5, 5, 1, 1, 1]))[0]?.direction).toBe("declining");
    const near = trendOf(build([2, 2, 2, 3, 2, 2]))[0];
    expect(near?.delta).toBeCloseTo(1 / 3, 6);
    expect(near?.direction).toBe("improving");
  });

  it("sessions that share a date are ordered by createdAt", () => {
    const scores = [1, 1, 1, 5, 5, 5];
    const sessions = scores.map((score, index) => row("Zorblax", TODAY, 10, score, (index + 1) * 10));
    expect(trendOf(sessions)[0]?.direction).toBe("improving");
    const dateWins = [
      row("Zorblax", shiftDays(TODAY, -5), 10, 1, 100),
      row("Zorblax", shiftDays(TODAY, -4), 10, 1, 100),
      row("Zorblax", shiftDays(TODAY, -3), 10, 1, 100),
      row("Zorblax", shiftDays(TODAY, -2), 10, 5, 1),
      row("Zorblax", shiftDays(TODAY, -1), 10, 5, 1),
      row("Zorblax", TODAY, 10, 5, 1),
    ];
    expect(trendOf(dateWins)[0]?.direction).toBe("improving");
  });

  it("sessions outside the window do not fill the six", () => {
    const old = [1, 2, 3].map((index) => row("Zorblax", shiftDays(TODAY, -40 - index), 10, 5, index));
    const recent = [1, 2, 3, 4, 5].map((index) => row("Zorblax", shiftDays(TODAY, -index), 10, 2, index + 10));
    const sessions = [...old, ...recent];
    expect(trendOf(sessions)[0]?.status).toBe("building_baseline");
    expect(trendOf(sessions)[0]?.sessionsHave).toBe(5);
  });

  it("verified confidence changes the delta", () => {
    const sessions = [1, 1, 1, 5, 5, 5].map((score, index) =>
      row("Zorblax", shiftDays(TODAY, -(5 - index)), 10, score === 1 ? 5 : 1, index + 1, score),
    );
    expect(trendOf(sessions)[0]?.direction).toBe("improving");
  });
});

describe("sample data analytics", () => {
  const sessions = buildSampleSessions(TODAY, new Date(2026, 11, 18, 12, 0, 0));

  it("classifies the five sample subjects from their real totals", () => {
    const matrix = matrixOf(sessions);
    expect(matrix.medianMinutes).toBe(170);
    const byKey = new Map(matrix.subjects.map((subject) => [subject.subjectKey, subject.quadrant]));
    expect(byKey.get("mathematics")).toBe("stronghold");
    expect(byKey.get("physics")).toBe("effort_trap");
    expect(byKey.get("chemistry")).toBe("stronghold");
    expect(byKey.get("history")).toBe("neglected_risk");
    expect(byKey.get("literature")).toBe("high_efficiency");
  });

  it("freshness and trajectory match the hand totals", () => {
    expect(freshDiffs(freshOf(sessions), sessions, TODAY)).toEqual([]);
    const fresh = new Map(freshOf(sessions).map((item) => [item.subjectKey, item.freshness]));
    expect(fresh.get("mathematics")).toBe(100);
    expect(fresh.get("physics")).toBe(100);
    expect(fresh.get("chemistry")).toBe(65);
    expect(fresh.get("history")).toBe(40);
    expect(fresh.get("literature")).toBe(94);
    expect(trajectoryDiffs(trendOf(sessions), sessions, TODAY, 30)).toEqual([]);
    const trend = new Map(trendOf(sessions).map((item) => [item.subjectKey, item]));
    expect(trend.get("mathematics")?.direction).toBe("improving");
    expect(trend.get("physics")?.direction).toBe("improving");
    expect(trend.get("chemistry")?.status).toBe("building_baseline");
    expect(trend.get("history")?.status).toBe("building_baseline");
  });
});

describe("timezone", () => {
  it("switching TZ changes the zone and leaves date-key results alone", () => {
    const sessions = [
      row("Zorblax", "2026-03-07", 30, 2, 1),
      row("Zorblax", "2026-03-08", 30, 3, 2),
      row("Poetry", "2026-03-10", 40, 5, 3),
      row("Poetry", "2026-03-04", 10, 5, 4),
    ];
    const today = "2026-03-10";
    process.env.TZ = "Pacific/Kiritimati";
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Pacific/Kiritimati");
    expect(new Date().getTimezoneOffset()).toBe(-840);
    const first = JSON.stringify(effortConfidenceMatrix(sessions, today, 30));
    process.env.TZ = "America/Los_Angeles";
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("America/Los_Angeles");
    expect(new Date().getTimezoneOffset()).toBe(480);
    const second = JSON.stringify(effortConfidenceMatrix(sessions, today, 30));
    process.env.TZ = "Asia/Kolkata";
    expect(["Asia/Kolkata", "Asia/Calcutta"]).toContain(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(new Date().getTimezoneOffset()).toBe(-330);
    const third = JSON.stringify(revisionFreshness(sessions, today));
    process.env.TZ = "UTC";
    const fourth = JSON.stringify(revisionFreshness(sessions, today));
    expect(first).toBe(second);
    expect(third).toBe(fourth);
  });
});

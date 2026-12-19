// Alerts against PRD 8.6, TRD 6.3-6.4, SPEC QA-16 to QA-18, CONFLICT_LOG D2.
import { describe, expect, it } from "vitest";
import { computeAlerts, extendAlertActions, formatDuration, type Alert } from "../../lib/alerts";
import { makeSubjectKey } from "../../lib/schemas";
import { normaliseSubjectDisplay } from "../../lib/subject-color";
import type { StudySession } from "../../lib/types";
import {
  TODAY,
  alertDiffs,
  dayGap,
  durationText,
  loggedMinutes,
  makeSession,
  shiftDays,
  type AlertView,
} from "./oracle";

function view(alert: Alert): AlertView {
  return {
    kind: alert.kind,
    message: alert.message,
    subject: alert.subject,
    subjectKey: alert.subjectKey,
    actionIds: alert.actions.map((action) => action.id),
  };
}

function check(sessions: StudySession[], goal = 600, today = TODAY): Alert[] {
  const alerts = computeAlerts({ sessions, weeklyGoalMinutes: goal }, today);
  expect(alertDiffs(alerts.map(view), sessions, goal, today)).toEqual([]);
  return alerts;
}

function inactivity(alerts: Alert[]): Alert[] {
  return alerts.filter((alert) => alert.kind === "inactivity");
}

describe("formatDuration hours and minutes", () => {
  it.each([
    [0, "0 minutes"],
    [1, "1 minute"],
    [59, "59 minutes"],
    [60, "1 hour"],
    [61, "1 hour 1 minute"],
    [90, "1 hour 30 minutes"],
    [120, "2 hours"],
    [420, "7 hours"],
    [600, "10 hours"],
    [1439, "23 hours 59 minutes"],
    [1440, "24 hours"],
    [10080, "168 hours"],
  ])("%i minutes -> %s", (minutes, text) => {
    expect(durationText(minutes)).toBe(text);
    expect(formatDuration(minutes)).toBe(text);
  });
});

describe("inactivity threshold", () => {
  it("QA-17: 2 local days is silent", () => {
    const session = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -2), createdAt: 1 });
    expect(dayGap(session.date, TODAY)).toBe(2);
    expect(inactivity(check([session]))).toEqual([]);
  });

  it("QA-18: 3 local days alerts with the name and the count", () => {
    const session = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -3), createdAt: 1 });
    const alerts = inactivity(check([session]));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toContain("Zorblax");
    expect(alerts[0]?.message).toContain("3 day");
    expect(alerts[0]?.message).not.toContain("Science");
    expect(alerts[0]?.message).not.toContain("7 hours");
  });

  it("uses the real name for C++, Étude, an emoji, and a 60-character name", () => {
    const longName = "Abcdefghij".repeat(6);
    expect(longName).toHaveLength(60);
    for (const subject of ["C++", "Étude", "😀", longName, "Science"]) {
      const alerts = inactivity(check([makeSession({ subject, date: shiftDays(TODAY, -4), createdAt: 1 })]));
      // The name is shown in Title Case: only the letter case of words changes, never the characters.
      expect(alerts[0]?.message).toContain(normaliseSubjectDisplay(subject));
      expect(alerts[0]?.message.toLowerCase()).toContain(subject.toLowerCase());
      expect(alerts[0]?.message).toContain("4 day");
    }
  });

  it("shows one alert per subject when 12 are inactive", () => {
    const names = ["C++", "Étude", "😀", "Zorblax", "Science", "Quantum Physics", "Law", "Music", "Drama", "Logic", "Art", "Poetry"];
    const sessions = names.map((subject, index) =>
      makeSession({
        subject,
        date: shiftDays(TODAY, -(3 + (index % 4))),
        minutes: index === 0 ? 1 : 30,
        selfReportedConfidence: 4,
        createdAt: index + 1,
        id: `n${index}`,
      }),
    );
    const alerts = inactivity(check(sessions, 10080));
    expect(alerts).toHaveLength(12);
    for (const session of sessions) {
      const alert = alerts.find((item) => item.subjectKey === session.subjectKey);
      expect(alert?.message).toContain(session.subject);
      expect(alert?.message).toContain(`${dayGap(session.date, TODAY)} day`);
    }
  });

  it("keeps the first spelling (CONFLICT_LOG row 15)", () => {
    const sessions = [
      makeSession({ subject: "ÉTUDE", date: shiftDays(TODAY, -4), createdAt: 2, id: "b" }),
      makeSession({ subject: "Étude", date: shiftDays(TODAY, -6), createdAt: 1, id: "a" }),
    ];
    expect(sessions[0]?.subjectKey).toBe(sessions[1]?.subjectKey);
    const alerts = inactivity(check(sessions));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toContain("Étude");
    expect(alerts[0]?.subject).toBe("Étude");
  });

  it("subjects with no sessions produce no inactivity alert", () => {
    expect(inactivity(check([]))).toEqual([]);
  });

  it("adding a session today clears the alert", () => {
    const old = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -3), createdAt: 1, id: "old" });
    expect(inactivity(check([old]))).toHaveLength(1);
    const today = makeSession({ subject: "Zorblax", date: TODAY, createdAt: 2, id: "new", minutes: 1 });
    expect(inactivity(check([old, today]))).toEqual([]);
  });

  it("editing the date forward or back toggles the alert", () => {
    const session = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -3), createdAt: 1, id: "s" });
    expect(inactivity(check([session]))).toHaveLength(1);
    const forward = { ...session, date: shiftDays(TODAY, -2), updatedAt: 2 };
    expect(inactivity(check([forward]))).toEqual([]);
    const back = { ...forward, date: shiftDays(TODAY, -9), updatedAt: 3 };
    const alerts = inactivity(check([back]));
    expect(alerts[0]?.message).toContain("9 day");
  });

  it("deleting the only recent session brings the alert back", () => {
    const ancient = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -10), createdAt: 1, id: "old" });
    const recent = makeSession({ subject: "Zorblax", date: TODAY, createdAt: 2, id: "new" });
    expect(inactivity(check([ancient, recent]))).toEqual([]);
    const alerts = inactivity(check([ancient]));
    expect(alerts[0]?.message).toContain("10 day");
  });

  it("a future session does not alert and does not throw", () => {
    const future = makeSession({
      subject: "Zorblax",
      date: shiftDays(TODAY, 5),
      minutes: 1439,
      selfReportedConfidence: 1,
      createdAt: 1,
    });
    expect(dayGap(future.date, TODAY)).toBe(-5);
    const alerts = check([future]);
    expect(inactivity(alerts)).toEqual([]);
    expect(alerts.find((alert) => alert.kind === "goal_gap")?.message).toContain("10 hours");
  });

  it("counts month and year boundaries as calendar days", () => {
    const march = "2026-03-01";
    expect(dayGap("2026-02-26", march)).toBe(3);
    expect(inactivity(check([makeSession({ subject: "Zorblax", date: "2026-02-26" })], 600, march))).toHaveLength(1);
    expect(inactivity(check([makeSession({ subject: "Zorblax", date: "2026-02-27" })], 600, march))).toEqual([]);
    const january = "2026-01-02";
    expect(dayGap("2025-12-30", january)).toBe(3);
    expect(inactivity(check([makeSession({ subject: "Étude", date: "2025-12-30" })], 600, january))).toHaveLength(1);
    expect(inactivity(check([makeSession({ subject: "Étude", date: "2025-12-31" })], 600, january))).toEqual([]);
  });
});

describe("weekly goal gap", () => {
  it("QA-09 and QA-10: today and 6 days before count, day 7 does not", () => {
    const inside = makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -6), minutes: 180, selfReportedConfidence: 4 });
    const outside = makeSession({
      subject: "Zorblax",
      date: shiftDays(TODAY, -7),
      minutes: 500,
      selfReportedConfidence: 4,
      createdAt: 2,
      id: "out",
    });
    expect(shiftDays(TODAY, -6)).toBe("2026-12-12");
    expect(shiftDays(TODAY, -7)).toBe("2026-12-11");
    expect(loggedMinutes([inside, outside], TODAY)).toBe(180);
    const alerts = check([inside, outside], 600);
    expect(alerts.find((alert) => alert.kind === "goal_gap")?.message).toContain("7 hours");
    expect(alerts.find((alert) => alert.kind === "goal_gap")?.message).not.toContain("Science");
  });

  it("1 minute short is not the hardcoded 7 hour example", () => {
    const session = makeSession({ subject: "Science", date: TODAY, minutes: 599, selfReportedConfidence: 4 });
    const gap = check([session], 600).find((alert) => alert.kind === "goal_gap");
    expect(gap?.message).toContain("1 minute");
    expect(gap?.message).not.toContain("7 hours");
  });

  it("1439 minutes short uses 23 hours 59 minutes", () => {
    const gap = check([], 1439).find((alert) => alert.kind === "goal_gap");
    expect(gap?.message).toContain("23 hours 59 minutes");
    expect(gap?.message).not.toContain("7 hours");
    expect(gap?.message).not.toContain("Science");
  });

  it("equal to the goal is goal_met, one minute under is a gap, over shows the logged time", () => {
    const session = makeSession({ subject: "Zorblax", date: TODAY, minutes: 180, selfReportedConfidence: 4 });
    const equal = check([session], 180);
    expect(equal.some((alert) => alert.kind === "goal_met")).toBe(true);
    expect(equal.find((alert) => alert.kind === "goal_met")?.message).toContain("3 hours");
    const under = check([session], 181);
    expect(under.find((alert) => alert.kind === "goal_gap")?.message).toContain("1 minute");
    const over = check([session], 60);
    expect(over.find((alert) => alert.kind === "goal_met")?.message).toContain("3 hours");
    expect(over.some((alert) => alert.kind === "goal_gap")).toBe(false);
  });

  it("QA-16: a goal change updates the alert at once", () => {
    const session = makeSession({ subject: "Zorblax", date: TODAY, minutes: 100, selfReportedConfidence: 4 });
    expect(check([session], 100).some((alert) => alert.kind === "goal_met")).toBe(true);
    expect(check([session], 101).some((alert) => alert.kind === "goal_gap")).toBe(true);
    expect(check([session], 50).find((alert) => alert.kind === "goal_met")?.message).toContain("1 hour 40 minutes");
  });

  it("a DST calendar span still uses date keys", () => {
    const today = "2026-03-10";
    const onDst = makeSession({ subject: "Zorblax", date: "2026-03-08", minutes: 60, selfReportedConfidence: 4 });
    const edge = makeSession({
      subject: "Poetry",
      date: "2026-03-04",
      minutes: 30,
      selfReportedConfidence: 4,
      createdAt: 2,
      id: "edge",
    });
    const before = makeSession({
      subject: "Poetry",
      date: "2026-03-03",
      minutes: 400,
      selfReportedConfidence: 4,
      createdAt: 3,
      id: "before",
    });
    expect(dayGap("2026-03-08", today)).toBe(2);
    expect(loggedMinutes([onDst, edge, before], today)).toBe(90);
    check([onDst, edge, before], 90, today);
  });
});

describe("low confidence nudge", () => {
  it("fires at average 2.5 and stays quiet at 3", () => {
    const low = [
      makeSession({ subject: "Zorblax", date: TODAY, selfReportedConfidence: 2, minutes: 20, createdAt: 1, id: "a" }),
      makeSession({ subject: "Zorblax", date: TODAY, selfReportedConfidence: 3, minutes: 20, createdAt: 2, id: "b" }),
    ];
    const alerts = check(low);
    expect(alerts.some((alert) => alert.kind === "low_confidence")).toBe(true);
    const quiet = [
      makeSession({ subject: "Zorblax", date: TODAY, selfReportedConfidence: 3, createdAt: 1, id: "a" }),
    ];
    expect(check(quiet).some((alert) => alert.kind === "low_confidence")).toBe(false);
  });

  it("uses verified confidence instead of the self rating", () => {
    const session = makeSession({
      subject: "Zorblax",
      date: TODAY,
      selfReportedConfidence: 5,
      verifiedConfidence: 1,
    });
    expect(check([session]).some((alert) => alert.kind === "low_confidence")).toBe(true);
  });

  it("tie breaks by fewer minutes, then the older last date", () => {
    const fewer = [
      makeSession({ subject: "Alpha", date: TODAY, selfReportedConfidence: 2, minutes: 10, createdAt: 1, id: "a" }),
      makeSession({ subject: "Beta", date: TODAY, selfReportedConfidence: 2, minutes: 40, createdAt: 2, id: "b" }),
    ];
    expect(check(fewer).find((alert) => alert.kind === "low_confidence")?.subject).toBe("Alpha");
    const older = [
      makeSession({ subject: "Alpha", date: shiftDays(TODAY, -1), selfReportedConfidence: 2, minutes: 20, createdAt: 1, id: "a" }),
      makeSession({ subject: "Beta", date: TODAY, selfReportedConfidence: 2, minutes: 20, createdAt: 2, id: "b" }),
    ];
    expect(check(older).find((alert) => alert.kind === "low_confidence")?.subject).toBe("Alpha");
  });

  it("ignores a subject that is outside the seven day window", () => {
    const sessions = [
      makeSession({ subject: "Old", date: shiftDays(TODAY, -10), selfReportedConfidence: 1, minutes: 400, createdAt: 1, id: "old" }),
      makeSession({ subject: "Now", date: TODAY, selfReportedConfidence: 4, minutes: 20, createdAt: 2, id: "now" }),
    ];
    const alerts = check(sessions);
    expect(alerts.some((alert) => alert.kind === "low_confidence")).toBe(false);
    expect(inactivity(alerts).map((alert) => alert.subject)).toEqual(["Old"]);
  });
});

describe("action hook and determinism", () => {
  it("extendAlertActions returns a new array and does not mutate inputs", () => {
    const sessions = [makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -4), selfReportedConfidence: 4 })];
    const alerts = computeAlerts({ sessions, weeklyGoalMinutes: 30 }, TODAY);
    const snapshot = JSON.parse(JSON.stringify(alerts)) as Alert[];
    const next = extendAlertActions(alerts, () => [{ id: "ask_coach", label: "Ask Coach" }]);
    expect(next).not.toBe(alerts);
    expect(next[0]).not.toBe(alerts[0]);
    expect(next[0]?.actions).not.toBe(alerts[0]?.actions);
    expect(alerts).toEqual(snapshot);
    expect(next[0]?.actions.map((action) => action.id)).toContain("ask_coach");
    expect(alerts[0]?.actions.map((action) => action.id)).not.toContain("ask_coach");
  });

  it("phase 1 emits only log_session, never fix_in_plan or ask_coach", () => {
    const sessions = [
      makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -4), selfReportedConfidence: 1, minutes: 20, createdAt: 1, id: "a" }),
    ];
    const alerts = check(sessions, 1000);
    expect(alerts.map((alert) => alert.kind).sort()).toEqual(["goal_gap", "inactivity", "low_confidence"]);
    for (const alert of alerts) {
      expect(alert.actions.map((action) => action.id)).toEqual(["log_session"]);
    }
    expect(JSON.stringify(alerts)).not.toContain("fix_in_plan");
    expect(JSON.stringify(alerts)).not.toContain("ask_coach");
  });

  // D2/D5: each alert card has one Phase 1 action, "Log a session", goal_met included.
  it("every card that needs an action has one log_session action; goal_met has none (fix pass item 8)", () => {
    const sessions = [makeSession({ subject: "Zorblax", date: TODAY, minutes: 90, selfReportedConfidence: 5 })];
    const alerts = check(sessions, 60);
    const met = alerts.find((alert) => alert.kind === "goal_met");
    expect(met?.actions.map((action) => action.id)).toEqual([]);
  });

  it("is deterministic and ignores session array order", () => {
    const sessions = [
      makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -8), selfReportedConfidence: 1, minutes: 40, createdAt: 2, id: "b" }),
      makeSession({ subject: "C++", date: shiftDays(TODAY, -3), selfReportedConfidence: 4, minutes: 15, createdAt: 1, id: "a" }),
      makeSession({ subject: "Étude", date: TODAY, selfReportedConfidence: 2, minutes: 10, createdAt: 3, id: "c" }),
    ];
    const state = { sessions, weeklyGoalMinutes: 600 };
    const first = computeAlerts(state, TODAY);
    const second = computeAlerts(state, TODAY);
    expect(second).toEqual(first);
    const flipped = computeAlerts({ sessions: [...sessions].reverse(), weeklyGoalMinutes: 600 }, TODAY);
    expect(flipped).toEqual(first);
    const kinds = first.map((alert) => alert.kind);
    const rank = (kind: string) => (kind === "inactivity" ? 0 : kind === "goal_gap" || kind === "goal_met" ? 1 : 2);
    const sorted = [...kinds].sort((a, b) => rank(a) - rank(b));
    expect(kinds).toEqual(sorted);
  });

  it("does not mutate a frozen session list", () => {
    const sessions = Object.freeze([
      Object.freeze(makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -3), selfReportedConfidence: 2 })),
    ]);
    expect(() => check([...sessions])).not.toThrow();
    // The runtime value stays frozen; the cast only satisfies the mutable parameter type.
    const frozen = sessions as unknown as StudySession[];
    expect(() => computeAlerts({ sessions: frozen, weeklyGoalMinutes: 600 }, TODAY)).not.toThrow();
  });

  it("subject keys follow the documented normalize rule", () => {
    expect(makeSubjectKey("  Étude  ")).toBe("étude");
    expect(makeSubjectKey("C++")).toBe("c++");
    expect(makeSubjectKey("A   B")).toBe("a b");
  });
});

import { describe, expect, it } from "vitest";
import {
  computeAlerts,
  extendAlertActions,
  formatDuration,
  type Alert,
  type AlertAction,
  type AlertState,
} from "../lib/alerts";
import { addLocalDays } from "../lib/date";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-18";
const ago = (days: number) => addLocalDays(TODAY, -days);

function stateOf(sessions: ReturnType<typeof makeSession>[], weeklyGoalMinutes = 600): AlertState {
  return { sessions, weeklyGoalMinutes };
}

function byKind(alerts: Alert[], kind: Alert["kind"]): Alert[] {
  return alerts.filter((alert) => alert.kind === kind);
}

describe("formatDuration", () => {
  it.each([
    [0, "0 minutes"],
    [1, "1 minute"],
    [59, "59 minutes"],
    [60, "1 hour"],
    [61, "1 hour 1 minute"],
    [120, "2 hours"],
    [450, "7 hours 30 minutes"],
    [1440, "24 hours"],
  ])("formats %i minutes as %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });

  it("rounds fractions and treats negative or non-finite input as zero", () => {
    expect(formatDuration(59.6)).toBe("1 hour");
    expect(formatDuration(-5)).toBe("0 minutes");
    expect(formatDuration(Number.NaN)).toBe("0 minutes");
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe("0 minutes");
  });
});

describe("inactivity alerts", () => {
  it("gives no alert at 2 days and one alert at 3 days", () => {
    const two = computeAlerts(stateOf([makeSession({ subject: "Topic Two", date: ago(2) })]), TODAY);
    expect(byKind(two, "inactivity")).toHaveLength(0);

    const three = computeAlerts(stateOf([makeSession({ subject: "Topic Three", date: ago(3) })]), TODAY);
    const alerts = byKind(three, "inactivity");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.message).toBe("You haven't studied Topic Three for 3 days. Time to revise it!");
  });

  it("uses the real subject name and the real day count", () => {
    const alerts = computeAlerts(
      stateOf([makeSession({ subject: "Zebra Studies", date: ago(11) })]),
      TODAY,
    );
    const alert = byKind(alerts, "inactivity")[0];
    expect(alert?.message).toContain("Zebra Studies");
    expect(alert?.message).toContain("11 days");
    expect(alert?.subjectKey).toBe("zebra studies");
    expect(alert?.id).toBe("inactivity:zebra studies");
  });

  it("counts the last session across all history, not only this week", () => {
    const alerts = computeAlerts(
      stateOf([
        makeSession({ subject: "Old", date: ago(200) }),
        makeSession({ subject: "Old", date: ago(40) }),
      ]),
      TODAY,
    );
    expect(byKind(alerts, "inactivity")[0]?.message).toContain("for 40 days");
  });

  it("vanishes the moment a session is added today", () => {
    const before = stateOf([makeSession({ subject: "Gamma", date: ago(6) })]);
    expect(byKind(computeAlerts(before, TODAY), "inactivity")).toHaveLength(1);
    const after = stateOf([...before.sessions, makeSession({ subject: "Gamma", date: TODAY })]);
    expect(byKind(computeAlerts(after, TODAY), "inactivity")).toHaveLength(0);
  });

  it("sorts the longest gap first and gives one alert per subject", () => {
    const alerts = byKind(
      computeAlerts(
        stateOf([
          makeSession({ subject: "Short", date: ago(4) }),
          makeSession({ subject: "Long", date: ago(9) }),
          makeSession({ subject: "Long", date: ago(15) }),
          makeSession({ subject: "Mid", date: ago(6) }),
        ]),
        TODAY,
      ),
      "inactivity",
    );
    expect(alerts.map((alert) => alert.subject)).toEqual(["Long", "Mid", "Short"]);
  });

  it("handles unusual subject names", () => {
    const alerts = byKind(
      computeAlerts(
        stateOf([
          makeSession({ subject: "C++", date: ago(5) }),
          makeSession({ subject: "Étude", date: ago(4) }),
          makeSession({ subject: "<b>x</b> & \"y\"", date: ago(3) }),
        ]),
        TODAY,
      ),
      "inactivity",
    );
    expect(alerts.map((alert) => alert.message)).toEqual([
      "You haven't studied C++ for 5 days. Time to revise it!",
      "You haven't studied Étude for 4 days. Time to revise it!",
      "You haven't studied <b>x</b> & \"y\" for 3 days. Time to revise it!",
    ]);
  });

  it("ignores sessions dated after today", () => {
    const alerts = computeAlerts(stateOf([makeSession({ subject: "Future", date: addLocalDays(TODAY, 2) })]), TODAY);
    expect(byKind(alerts, "inactivity")).toHaveLength(0);
  });

  it("offers one real action with the subject prefilled", () => {
    const alert = byKind(
      computeAlerts(stateOf([makeSession({ subject: "Delta", date: ago(5) })]), TODAY),
      "inactivity",
    )[0];
    expect(alert?.actions).toEqual([{ id: "log_session", label: "Log a session", subjectKey: "delta" }]);
  });
});

describe("weekly goal alerts", () => {
  it("shows the real remaining time when below the goal", () => {
    const alerts = computeAlerts(
      stateOf([makeSession({ date: TODAY, minutes: 150 }), makeSession({ date: ago(6), minutes: 90 })], 600),
      TODAY,
    );
    const gap = byKind(alerts, "goal_gap");
    expect(gap).toHaveLength(1);
    expect(gap[0]?.message).toBe("You're 6 hours short of this week's target.");
    expect(byKind(alerts, "goal_met")).toHaveLength(0);
  });

  it("builds the remaining time from the live goal", () => {
    const alerts = computeAlerts(stateOf([makeSession({ date: TODAY, minutes: 30 })], 100), TODAY);
    expect(byKind(alerts, "goal_gap")[0]?.message).toBe("You're 1 hour 10 minutes short of this week's target.");
  });

  it("shows the empty state as a goal gap of the full goal", () => {
    const alerts = computeAlerts(stateOf([], 450), TODAY);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.kind).toBe("goal_gap");
    expect(alerts[0]?.message).toBe("You're 7 hours 30 minutes short of this week's target.");
  });

  it("switches to goal_met exactly at the goal", () => {
    const alerts = computeAlerts(stateOf([makeSession({ date: TODAY, minutes: 600 })], 600), TODAY);
    expect(byKind(alerts, "goal_gap")).toHaveLength(0);
    const met = byKind(alerts, "goal_met");
    expect(met).toHaveLength(1);
    expect(met[0]?.message).toContain("10 hours");
    expect(met[0]?.actions).toEqual([{ id: "log_session", label: "Log a session" }]);
  });

  it("stays below the goal by one minute", () => {
    const alerts = computeAlerts(stateOf([makeSession({ date: TODAY, minutes: 599 })], 600), TODAY);
    expect(byKind(alerts, "goal_gap")[0]?.message).toBe("You're 1 minute short of this week's target.");
  });

  it("shows the real logged time when the goal is exceeded", () => {
    const alerts = computeAlerts(stateOf([makeSession({ date: TODAY, minutes: 725 })], 600), TODAY);
    const met = byKind(alerts, "goal_met")[0];
    expect(met?.message).toContain("12 hours 5 minutes");
    expect(met?.message).toContain("10 hours");
  });

  it("never shows both a gap and a met alert", () => {
    for (const logged of [0, 1, 599, 600, 601, 5000]) {
      const alerts = computeAlerts(stateOf([makeSession({ date: TODAY, minutes: Math.max(1, logged) })], 600), TODAY);
      expect(byKind(alerts, "goal_gap").length + byKind(alerts, "goal_met").length).toBe(1);
    }
  });

  it("counts only the rolling seven days", () => {
    const alerts = computeAlerts(
      stateOf([makeSession({ date: ago(7), minutes: 600 }), makeSession({ date: ago(6), minutes: 60 })], 600),
      TODAY,
    );
    expect(byKind(alerts, "goal_gap")[0]?.message).toBe("You're 9 hours short of this week's target.");
  });

  it("updates when the goal changes", () => {
    const sessions = [makeSession({ date: TODAY, minutes: 300 })];
    expect(byKind(computeAlerts(stateOf(sessions, 600), TODAY), "goal_gap")).toHaveLength(1);
    expect(byKind(computeAlerts(stateOf(sessions, 300), TODAY), "goal_met")).toHaveLength(1);
  });

  it("gives the goal gap alert a log_session action without a subject", () => {
    const alert = byKind(computeAlerts(stateOf([], 600), TODAY), "goal_gap")[0];
    expect(alert?.actions).toEqual([{ id: "log_session", label: "Log a session" }]);
  });
});

describe("low-confidence alert", () => {
  it("names the weakest subject with its real average", () => {
    const alerts = computeAlerts(
      stateOf([
        makeSession({ subject: "Weak One", date: ago(1), selfReportedConfidence: 2 }),
        makeSession({ subject: "Weak One", date: ago(2), selfReportedConfidence: 3 }),
        makeSession({ subject: "Strong One", date: ago(1), selfReportedConfidence: 5 }),
      ]),
      TODAY,
    );
    const alert = byKind(alerts, "low_confidence")[0];
    expect(alert?.message).toContain("Weak One");
    expect(alert?.message).toContain("2.5 out of 5");
    expect(alert?.actions).toEqual([{ id: "log_session", label: "Log a session", subjectKey: "weak one" }]);
  });

  it("appears at exactly 2.5 and not at 2.6", () => {
    const at = computeAlerts(
      stateOf([
        makeSession({ subject: "Edge", date: ago(1), selfReportedConfidence: 2 }),
        makeSession({ subject: "Edge", date: ago(1), selfReportedConfidence: 3 }),
      ]),
      TODAY,
    );
    expect(byKind(at, "low_confidence")).toHaveLength(1);

    const above = computeAlerts(
      stateOf(
        [2, 3, 3, 3, 2].map((rating) =>
          makeSession({ subject: "Edge", date: ago(1), selfReportedConfidence: rating as 2 | 3 }),
        ),
      ),
      TODAY,
    );
    expect(byKind(above, "low_confidence")).toHaveLength(0);
  });

  it("uses verified confidence when present", () => {
    const sessions = [
      makeSession({ subject: "Audited", date: ago(1), selfReportedConfidence: 5, verifiedConfidence: 2 }),
    ];
    const alert = byKind(computeAlerts(stateOf(sessions), TODAY), "low_confidence")[0];
    expect(alert?.message).toContain("2 out of 5");
  });

  it("ignores sessions outside the seven-day window", () => {
    const alerts = computeAlerts(
      stateOf([makeSession({ subject: "Old Low", date: ago(7), selfReportedConfidence: 1 })]),
      TODAY,
    );
    expect(byKind(alerts, "low_confidence")).toHaveLength(0);
  });
});

describe("alert order and purity", () => {
  it("returns inactivity, then goal, then low confidence", () => {
    const alerts = computeAlerts(
      stateOf([
        makeSession({ subject: "Quiet", date: ago(8), selfReportedConfidence: 4 }),
        makeSession({ subject: "Shaky", date: ago(1), selfReportedConfidence: 1, minutes: 20 }),
      ]),
      TODAY,
    );
    expect(alerts.map((alert) => alert.kind)).toEqual(["inactivity", "goal_gap", "low_confidence"]);
  });

  it("returns only the goal alert for an empty state and nothing for an invalid goal", () => {
    expect(computeAlerts(stateOf([]), TODAY).map((alert) => alert.kind)).toEqual(["goal_gap"]);
    expect(computeAlerts(stateOf([], 0), TODAY)).toEqual([]);
  });

  it("does not change a frozen state and gives the same result twice", () => {
    const state = deepFreeze(
      stateOf([makeSession({ subject: "Frozen", date: ago(4) }), makeSession({ date: TODAY, minutes: 45 })]),
    );
    expect(computeAlerts(state, TODAY)).toEqual(computeAlerts(state, TODAY));
  });

  it("does not throw for an invalid today", () => {
    expect(() => computeAlerts(stateOf([makeSession()]), "not-a-date")).not.toThrow();
    expect(byKind(computeAlerts(stateOf([makeSession()]), "not-a-date"), "inactivity")).toHaveLength(0);
  });

  it("recomputes after an edit, a delete and a new session", () => {
    const old = makeSession({ subject: "Lively", date: ago(5) });
    expect(byKind(computeAlerts(stateOf([old]), TODAY), "inactivity")).toHaveLength(1);
    const edited = { ...old, date: ago(1) };
    expect(byKind(computeAlerts(stateOf([edited]), TODAY), "inactivity")).toHaveLength(0);
    expect(byKind(computeAlerts(stateOf([]), TODAY), "inactivity")).toHaveLength(0);
  });
});

describe("extendAlertActions", () => {
  const base = (): Alert[] =>
    computeAlerts(stateOf([makeSession({ subject: "Hook", date: ago(5), selfReportedConfidence: 5 })]), TODAY);

  it("adds the extender's actions to a new array without changing the input", () => {
    const alerts = deepFreeze(base());
    const extra: AlertAction = { id: "ask_coach", label: "Ask coach" };
    const extended = extendAlertActions(alerts, (alert) => (alert.kind === "inactivity" ? [extra] : []));

    expect(extended).not.toBe(alerts);
    expect(extended[0]).not.toBe(alerts[0]);
    expect(extended[0]?.actions.map((action) => action.id)).toEqual(["log_session", "ask_coach"]);
    expect(alerts[0]?.actions.map((action) => action.id)).toEqual(["log_session"]);
    expect(extended[1]?.actions).toEqual(alerts[1]?.actions);
  });

  it("never mutates the shared action objects", () => {
    const alerts = base();
    const extended = extendAlertActions(alerts, () => [{ id: "fix_in_plan", label: "Fix" }]);
    const copy = extended[0]?.actions[0];
    if (copy) copy.label = "Changed";
    expect(copy).toBeDefined();
    expect(alerts[0]?.actions[0]?.label).toBe("Log a session");
  });

  it("returns equal alerts for an extender that adds nothing", () => {
    const alerts = base();
    expect(extendAlertActions(alerts, () => [])).toEqual(alerts);
  });

  it("produces no fix_in_plan or ask_coach by itself", () => {
    const ids = computeAlerts(
      stateOf([
        makeSession({ subject: "A", date: ago(8) }),
        makeSession({ subject: "B", date: ago(1), selfReportedConfidence: 1 }),
      ]),
      TODAY,
    ).flatMap((alert) => alert.actions.map((action) => action.id));
    expect(ids.every((id) => id === "log_session")).toBe(true);
  });
});

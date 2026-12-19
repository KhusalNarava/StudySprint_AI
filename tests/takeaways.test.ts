import { describe, expect, it } from "vitest";
import type { InsightCard } from "../lib/insights";
import { buildTakeaways, formatShortDuration, withoutInsightRepeats, type Takeaway } from "../lib/takeaways";
import type { Confidence, StudySession } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-19"; // week window: 2026-12-13 to 2026-12-19, month window: 2026-11-20 to 2026-12-19

function s(subject: string, date: string, minutes: number, confidence: Confidence): StudySession {
  return makeSession({ subject, date, minutes, selfReportedConfidence: confidence });
}

function state(sessions: StudySession[], weeklyGoalMinutes = 600) {
  return deepFreeze({ sessions, weeklyGoalMinutes });
}

describe("formatShortDuration", () => {
  it("writes hours and minutes in short form", () => {
    expect(formatShortDuration(265)).toBe("4 h 25 min");
    expect(formatShortDuration(120)).toBe("2 h");
    expect(formatShortDuration(45)).toBe("45 min");
    expect(formatShortDuration(0)).toBe("0 min");
    expect(formatShortDuration(Number.NaN)).toBe("0 min");
    expect(formatShortDuration(-5)).toBe("0 min");
  });
});

describe("buildTakeaways: no data", () => {
  it("returns [] with no sessions, even with a goal", () => {
    expect(buildTakeaways(state([]), TODAY)).toEqual([]);
  });
  it("returns [] for an invalid today", () => {
    expect(buildTakeaways(state([s("Maths", TODAY, 30, 3)]), "nope")).toEqual([]);
  });
});

describe("rule 1: highest confidence, few sessions this month", () => {
  const base = [
    s("Physics", "2026-12-19", 30, 3),
    s("Physics", "2026-12-18", 30, 3),
    s("Physics", "2026-12-17", 30, 3),
    s("Physics", "2026-12-16", 30, 3),
  ];

  it("names the subject with its session count", () => {
    const result = buildTakeaways(state([...base, s("chemistry", "2026-12-10", 40, 5)]), TODAY);
    expect(result[0]).toEqual({
      id: "high-confidence:chemistry",
      text: "Chemistry has your highest confidence but only 1 session this month",
      action: { kind: "log-session", subjectKey: "chemistry", label: "New session" },
    });
  });

  it("uses the plural for 2 sessions", () => {
    const result = buildTakeaways(
      state([...base, s("Chemistry", "2026-12-10", 40, 5), s("Chemistry", "2026-12-09", 40, 4)]),
      TODAY,
    );
    expect(result[0].text).toBe("Chemistry has your highest confidence but only 2 sessions this month");
  });

  it("is skipped with 3 sessions, an average under 3.5, one subject, or an equal session count", () => {
    const three = ["2026-12-10", "2026-12-09", "2026-12-08"].map((d) => s("Chemistry", d, 40, 5));
    expect(buildTakeaways(state([...base, ...three]), TODAY).some((t) => t.id.startsWith("high-confidence"))).toBe(false);

    const under = buildTakeaways(
      state([...base, s("Chemistry", "2026-12-10", 40, 3), s("Chemistry", "2026-12-09", 40, 3), s("Chemistry", "2026-12-08", 40, 4)]),
      TODAY,
    );
    expect(under.some((t) => t.id.startsWith("high-confidence"))).toBe(false);

    expect(buildTakeaways(state([s("Chemistry", "2026-12-10", 40, 5)]), TODAY).some((t) => t.id.startsWith("high-confidence"))).toBe(false);

    const equal = buildTakeaways(state([s("Chemistry", "2026-12-18", 40, 5), s("Physics", "2026-12-18", 40, 4)]), TODAY);
    expect(equal.some((t) => t.id.startsWith("high-confidence"))).toBe(false);
  });

  it("an average of exactly 3.5 is enough", () => {
    const result = buildTakeaways(state([...base, s("Chemistry", "2026-12-10", 40, 3), s("Chemistry", "2026-12-09", 40, 4)]), TODAY);
    expect(result[0].id).toBe("high-confidence:chemistry");
  });

  it("ignores sessions older than the month", () => {
    const result = buildTakeaways(state([...base, s("Chemistry", "2026-11-19", 40, 5)]), TODAY);
    expect(result.some((t) => t.id.startsWith("high-confidence"))).toBe(false);
  });
});

describe("rule 2: lowest confidence with a lot of time this week", () => {
  it("names the time and the average", () => {
    const result = buildTakeaways(
      state([s("Physics", "2026-12-19", 100, 2), s("Physics", "2026-12-18", 100, 2), s("Physics", "2026-12-17", 65, 3)]),
      TODAY,
    );
    expect(result[0]).toEqual({
      id: "low-confidence:physics",
      text: "Physics took 4 h 25 min this week but your confidence is 2.33 of 5",
      action: { kind: "revise", subjectKey: "physics", label: "Revise" },
    });
  });

  it("needs 120 minutes: 119 is skipped, 120 shows", () => {
    const less = buildTakeaways(state([s("Physics", TODAY, 119, 2)]), TODAY);
    expect(less.some((t) => t.id.startsWith("low-confidence"))).toBe(false);
    const exact = buildTakeaways(state([s("Physics", TODAY, 120, 2)]), TODAY);
    expect(exact[0].text).toBe("Physics took 2 h this week but your confidence is 2 of 5");
  });

  it("needs an average of 2.5 or lower: 2.5 shows, 2.6 is skipped", () => {
    const at = buildTakeaways(state([s("Physics", TODAY, 100, 2), s("Physics", TODAY, 100, 3)]), TODAY);
    expect(at[0].id).toBe("low-confidence:physics");
    const over = buildTakeaways(
      state([2, 3, 3, 3, 2].map((c) => s("Physics", TODAY, 100, c as Confidence))),
      TODAY,
    );
    expect(over.some((t) => t.id.startsWith("low-confidence"))).toBe(false);
  });

  it("ignores time from before the 7-day window", () => {
    const result = buildTakeaways(state([s("Physics", "2026-12-12", 300, 1)]), TODAY);
    expect(result.some((t) => t.id.startsWith("low-confidence"))).toBe(false);
  });
});

describe("rule 3: longest gap since a session", () => {
  it("names the subject and the days", () => {
    const result = buildTakeaways(state([s("history", "2026-12-11", 30, 3), s("Maths", TODAY, 30, 3)]), TODAY);
    expect(result[0]).toEqual({
      id: "days-since:history",
      text: "History: 8 days since your last session",
      action: { kind: "revise", subjectKey: "history", label: "Revise" },
    });
  });

  it("picks the longest gap and skips a gap under 3 days", () => {
    const result = buildTakeaways(
      state([s("History", "2026-12-11", 30, 3), s("Art", "2026-12-14", 30, 3), s("Maths", "2026-12-17", 30, 3)]),
      TODAY,
    );
    expect(result.filter((t) => t.id.startsWith("days-since")).map((t) => t.id)).toEqual(["days-since:history"]);
  });

  it("is absent when every subject was studied in the last 2 days", () => {
    const result = buildTakeaways(state([s("Maths", TODAY, 30, 3), s("Art", "2026-12-17", 30, 3)]), TODAY);
    expect(result.some((t) => t.id.startsWith("days-since"))).toBe(false);
  });
});

describe("rule 4: weekly goal", () => {
  it("shows the gap", () => {
    const result = buildTakeaways(state([s("Maths", TODAY, 200, 3)]), TODAY);
    expect(result).toEqual([
      {
        id: "goal-gap",
        text: "You are 6 h 40 min away from your weekly goal",
        action: { kind: "log-session", label: "New session" },
      },
    ]);
  });

  it("shows the goal reached, also at exactly the goal", () => {
    const result = buildTakeaways(state([s("Maths", TODAY, 700, 3)]), TODAY);
    expect(result[0].id).toBe("goal-met");
    expect(result[0].text).toBe("You reached your weekly goal with 11 h 40 min logged");
    expect(result[0].action).toBeUndefined();
    expect(buildTakeaways(state([s("Maths", TODAY, 600, 3)]), TODAY)[0].id).toBe("goal-met");
    expect(buildTakeaways(state([s("Maths", TODAY, 599, 3)]), TODAY)[0].id).toBe("goal-gap");
  });

  it("is absent when the goal is 0", () => {
    expect(buildTakeaways(state([s("Maths", TODAY, 30, 3)], 0), TODAY)).toEqual([]);
  });

  it("shows the full goal when sessions exist but none this week", () => {
    const result = buildTakeaways(state([s("Maths", "2026-12-01", 30, 3)]), TODAY);
    expect(result.map((t) => t.id)).toEqual(["days-since:maths", "goal-gap"]);
    expect(result[1].text).toBe("You are 10 h away from your weekly goal");
  });
});

describe("order, limit and wording", () => {
  const everything = [
    s("Chemistry", "2026-12-05", 40, 5),
    s("Physics", "2026-12-19", 100, 2),
    s("Physics", "2026-12-18", 100, 2),
    s("Physics", "2026-12-17", 65, 3),
    s("Physics", "2026-12-01", 30, 3),
    s("History", "2026-12-11", 30, 3),
  ];

  it("returns at most 3, in priority order, and drops the goal sentence", () => {
    const result = buildTakeaways(state(everything), TODAY);
    expect(result.map((t) => t.id)).toEqual(["high-confidence:chemistry", "low-confidence:physics", "days-since:history"]);
  });

  it("never repeats a subject (a subject in rule 1 is not named again by the gap rule)", () => {
    const result = buildTakeaways(state(everything), TODAY);
    const keys = result.map((t) => t.action?.subjectKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is deterministic and does not change its input", () => {
    const input = state(everything);
    expect(buildTakeaways(input, TODAY)).toEqual(buildTakeaways(input, TODAY));
  });

  it("uses calm words, no shame", () => {
    const texts = buildTakeaways(state(everything), TODAY).map((t) => t.text).join(" ");
    expect(texts).not.toMatch(/lazy|fail|behind|bad|poor|neglect|slack|should|must|!/i);
  });

  it("every action is one of the two kinds with a label", () => {
    for (const t of buildTakeaways(state(everything), TODAY)) {
      expect(["log-session", "revise"]).toContain(t.action?.kind);
      expect(t.action?.label.length).toBeGreaterThan(0);
    }
  });
});

describe("withoutInsightRepeats", () => {
  const card = (kind: InsightCard["kind"], subjectKey?: string): InsightCard => ({
    id: `${kind}:${subjectKey ?? ""}`,
    kind,
    title: "t",
    body: "b",
    evidence: [],
    action: subjectKey ? { kind: "open_subject", subjectKey } : { kind: "open_alerts" },
  });
  const items: Takeaway[] = [
    { id: "low-confidence:physics", text: "a", action: { kind: "revise", subjectKey: "physics", label: "Revise" } },
    { id: "days-since:history", text: "b", action: { kind: "revise", subjectKey: "history", label: "Revise" } },
    { id: "goal-gap", text: "c", action: { kind: "log-session", label: "New session" } },
  ];

  it("drops a takeaway whose subject or goal an insight already shows", () => {
    expect(withoutInsightRepeats(items, [card("effort_trap", "physics"), card("goal_gap_shift")]).map((t) => t.id)).toEqual([
      "days-since:history",
    ]);
  });

  it("keeps everything when no insight repeats it", () => {
    expect(withoutInsightRepeats(items, [])).toHaveLength(3);
  });
});
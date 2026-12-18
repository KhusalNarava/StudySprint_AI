import { formatDisplayDate } from "@/lib/date";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addLocalDays } from "../lib/date";
import { generateInsights, insightsEmptyReason, type InsightCard, type InsightState } from "../lib/insights";
import { buildSampleSessions } from "../lib/sample-data";
import type { Confidence, StudySession } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-18";
const ago = (days: number) => addLocalDays(TODAY, -days);
const NOW = new Date(2026, 11, 18, 12, 0, 0);

function stateOf(sessions: StudySession[], weeklyGoalMinutes = 600): InsightState {
  return { sessions, weeklyGoalMinutes };
}

function sampleState(extra: StudySession[] = [], weeklyGoalMinutes = 600): InsightState {
  return stateOf([...buildSampleSessions(TODAY, NOW), ...extra], weeklyGoalMinutes);
}

function make(subject: string, date: string, minutes: number, rating: Confidence): StudySession {
  return makeSession({ subject, date, minutes, selfReportedConfidence: rating });
}

const kinds = (cards: InsightCard[]) => cards.map((card) => card.kind);

describe("too little data", () => {
  it("returns nothing and reports what is needed for 0, 1 and 2 sessions", () => {
    for (let count = 0; count <= 2; count += 1) {
      const sessions = Array.from({ length: count }, () => make("Few", ago(1), 30, 1));
      expect(generateInsights(stateOf(sessions), TODAY)).toEqual([]);
      expect(insightsEmptyReason(stateOf(sessions), TODAY)).toEqual({ needed: 3, have: count });
    }
  });

  it("counts only sessions inside the 30-day window", () => {
    const sessions = [make("A", ago(29), 30, 3), make("A", ago(30), 30, 3), make("A", ago(60), 30, 3)];
    expect(insightsEmptyReason(stateOf(sessions), TODAY)).toEqual({ needed: 3, have: 1 });
    expect(generateInsights(stateOf(sessions), TODAY)).toEqual([]);
  });

  it("starts producing cards at exactly 3 sessions", () => {
    const sessions = [make("Solo", ago(8), 20, 1), make("Solo", ago(9), 20, 2), make("Solo", ago(10), 20, 2)];
    expect(insightsEmptyReason(stateOf(sessions), TODAY).have).toBe(3);
    expect(kinds(generateInsights(stateOf(sessions), TODAY))).toEqual(["neglected_low_confidence"]);
  });

  it("returns nothing for an invalid today", () => {
    expect(generateInsights(sampleState(), "nope")).toEqual([]);
  });
});

describe("populated data (sample sessions)", () => {
  const cards = generateInsights(sampleState(), TODAY);

  it("returns three cards in priority order", () => {
    expect(kinds(cards)).toEqual(["neglected_low_confidence", "effort_trap", "goal_gap_shift"]);
    expect(cards.map((card) => card.id)).toEqual(["neglected:history", "effort_trap:physics", "goal_shift"]);
  });

  it("names the neglected subject with its real numbers", () => {
    const card = cards[0];
    expect(card?.title).toContain("History");
    expect(card?.body).toContain("2.33 out of 5");
    expect(card?.body).toContain("8 days ago");
    expect(card?.evidence.join(" | ")).toContain("Last studied: " + formatDisplayDate(ago(8)));
    expect(card?.action).toEqual({ kind: "open_subject", subjectKey: "history" });
  });

  it("names the effort trap with minutes and average", () => {
    const card = cards[1];
    expect(card?.body).toContain("Physics");
    expect(card?.body).toContain("8 hours 55 minutes");
    expect(card?.body).toContain("2.14 out of 5");
    expect(card?.evidence.join(" | ")).toContain("median across subjects: 2 hours 50 minutes");
  });

  it("limits the goal shift to the real remaining gap", () => {
    const card = cards[2];
    expect(card?.body).toContain("1 hour short");
    expect(card?.body).toContain("30 minutes");
    expect(card?.body).toContain("Physics");
    expect(card?.action).toEqual({ kind: "open_alerts" });
  });

  it("shows evidence for every card and uses calm, non-causal wording", () => {
    for (const card of cards) {
      expect(card.evidence.length).toBeGreaterThan(0);
      expect(card.title.length).toBeGreaterThan(0);
      expect(`${card.title} ${card.body}`).not.toMatch(/\b(because|caused|causes|proves?|proof|clinically|scientific\w*|diagnos\w*|lazy|failing|fail)\b/i);
    }
    expect(cards.some((card) => /\b(may|could)\b/.test(card.body))).toBe(true);
  });

  it("does not mention a subject that is not in the data", () => {
    const state = stateOf([
      make("Alpha Sub", ago(8), 40, 1),
      make("Alpha Sub", ago(9), 40, 2),
      make("Beta Sub", ago(1), 40, 5),
      make("Beta Sub", ago(2), 40, 5),
    ]);
    const text = JSON.stringify(generateInsights(state, TODAY));
    for (const name of ["Mathematics", "Physics", "Chemistry", "History", "Literature"]) {
      expect(text).not.toContain(name);
    }
    expect(text).toContain("Alpha Sub");
  });

  it("is deterministic and does not change a frozen state", () => {
    const frozen = deepFreeze(sampleState());
    expect(generateInsights(frozen, TODAY)).toEqual(generateInsights(frozen, TODAY));
  });

  it("reacts to new data: studying the neglected subject today removes its card", () => {
    const after = generateInsights(sampleState([make("History", TODAY, 30, 4)]), TODAY);
    expect(after.map((card) => card.id)).not.toContain("neglected:history");
  });
});

describe("card 1: neglected low-confidence subject", () => {
  it("fires for low confidence with little time even when studied today", () => {
    const sessions = [
      make("Light", ago(1), 10, 2),
      make("Light", TODAY, 10, 2),
      make("Heavy", ago(1), 100, 4),
      make("Heavy", TODAY, 100, 4),
    ];
    const cards = generateInsights(stateOf(sessions, 1), TODAY);
    expect(cards[0]?.id).toBe("neglected:light");
    expect(cards[0]?.body).toContain("less time");
  });

  it("does not fire above 2.5 and fires at exactly 2.5", () => {
    const at = [make("Edge", ago(5), 20, 2), make("Edge", ago(5), 20, 3), make("Other", TODAY, 20, 4)];
    expect(kinds(generateInsights(stateOf(at, 1), TODAY))).toContain("neglected_low_confidence");
    const above = [make("Edge", ago(5), 20, 3), make("Edge", ago(5), 20, 3), make("Other", TODAY, 20, 4)];
    expect(kinds(generateInsights(stateOf(above, 1), TODAY))).not.toContain("neglected_low_confidence");
  });

  it("fires at 3 days inactive and not at 2 when the time is not low", () => {
    const build = (daysAgo: number) =>
      stateOf([make("Gap", ago(daysAgo), 50, 1), make("Gap", ago(daysAgo), 50, 1), make("Gap", ago(daysAgo), 50, 1)], 1);
    expect(kinds(generateInsights(build(3), TODAY))).toContain("neglected_low_confidence");
    expect(kinds(generateInsights(build(2), TODAY))).not.toContain("neglected_low_confidence");
  });

  it("uses verifiedConfidence", () => {
    const sessions = [3, 4, 5].map((rating) => ({
      ...make("Audited", ago(6), 20, rating as Confidence),
      verifiedConfidence: 1 as Confidence,
    }));
    expect(kinds(generateInsights(stateOf(sessions, 1), TODAY))).toContain("neglected_low_confidence");
  });

  it("picks the lowest average when several subjects qualify", () => {
    const sessions = [
      make("Two", ago(6), 20, 2),
      make("Two", ago(7), 20, 2),
      make("One", ago(6), 20, 1),
      make("One", ago(7), 20, 1),
    ];
    expect(generateInsights(stateOf(sessions, 1), TODAY)[0]?.id).toBe("neglected:one");
  });
});

describe("card 3: large time share with high confidence", () => {
  const share = (top: number, second: number, third: number) =>
    stateOf([make("Lead", ago(1), top, 5), make("Two", ago(2), second, 3), make("Three", ago(3), third, 3)], 60);

  it("fires at exactly 40 percent of the week", () => {
    const cards = generateInsights(share(40, 30, 30), TODAY);
    expect(kinds(cards)).toEqual(["time_share_high_confidence"]);
    expect(cards[0]?.body).toContain("40%");
    expect(cards[0]?.evidence[0]).toContain("40 minutes of 1 hour 40 minutes");
    expect(cards[0]?.action).toEqual({ kind: "open_history", subjectKey: "lead" });
  });

  it("does not fire at 39 percent", () => {
    expect(generateInsights(share(39, 31, 30), TODAY)).toEqual([]);
  });

  it("does not fire when the average is below 3.5", () => {
    const state = stateOf([make("Lead", ago(1), 80, 3), make("Two", ago(2), 10, 3), make("Three", ago(3), 10, 3)], 60);
    expect(generateInsights(state, TODAY)).toEqual([]);
  });

  it("ignores time outside the seven-day week", () => {
    const state = stateOf(
      [make("Lead", ago(9), 500, 5), make("Two", ago(1), 30, 3), make("Two", ago(2), 30, 3), make("Three", ago(3), 30, 3)],
      60,
    );
    expect(generateInsights(state, TODAY).map((card) => card.id)).not.toContain("time_share:lead");
  });
});

describe("card 4: goal gap with a realistic shift", () => {
  const gap = (goal: number) =>
    stateOf([make("Weak", ago(1), 30, 2), make("Weak", ago(1), 30, 2), make("Weak", ago(1), 30, 2)], goal);

  it("never suggests more than the remaining gap", () => {
    expect(generateInsights(gap(104), TODAY)[0]?.body).toContain("about 14 minutes");
    expect(generateInsights(gap(100), TODAY)[0]?.body).toContain("about 10 minutes");
    expect(generateInsights(gap(110), TODAY)[0]?.body).toContain("about 15 minutes");
    expect(generateInsights(gap(190), TODAY)[0]?.body).toContain("about 50 minutes");
  });

  it("is absent when the goal is met or exceeded", () => {
    expect(generateInsights(gap(90), TODAY)).toEqual([]);
    expect(generateInsights(gap(60), TODAY)).toEqual([]);
  });

  it("is absent when nothing was studied this week", () => {
    const old = stateOf([make("Past", ago(10), 30, 3), make("Past", ago(11), 30, 3), make("Past", ago(12), 30, 3)]);
    expect(kinds(generateInsights(old, TODAY))).not.toContain("goal_gap_shift");
  });
});

describe("card limit", () => {
  it("keeps the first three by priority when four conditions hold", () => {
    const heavyMath = [make("Mathematics", TODAY, 500, 5)];
    const four = generateInsights(sampleState(heavyMath, 2000), TODAY);
    expect(kinds(four)).toEqual(["neglected_low_confidence", "effort_trap", "time_share_high_confidence"]);
    const noGap = generateInsights(sampleState(heavyMath, 600), TODAY);
    expect(noGap.length).toBeLessThanOrEqual(3);
  });
});

const ZONES = ["America/Los_Angeles", "Asia/Kolkata", "Pacific/Kiritimati"];

describe.each(ZONES)("insights under TZ=%s", (zone) => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it("gives the same cards for the same local date", () => {
    const now = new Date(2026, 11, 18, 23, 30, 0);
    const state = stateOf(buildSampleSessions(TODAY, now));
    expect(generateInsights(state, TODAY).map((card) => card.id)).toEqual([
      "neglected:history",
      "effort_trap:physics",
      "goal_shift",
    ]);
    expect(insightsEmptyReason(state, TODAY)).toEqual({ needed: 3, have: 25 });
  });
});

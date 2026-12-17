// Insights against PRD 9.4, TRD 6.8, SPEC QA-21, CONFLICT_LOG row 14.
import { describe, expect, it } from "vitest";
import { generateInsights, type InsightCard } from "../../lib/insights";
import { buildSampleSessions } from "../../lib/sample-data";
import type { StudySession } from "../../lib/types";
import { TODAY, makeSession, shiftDays } from "./oracle";

const BANNED = /because of|caused|proves|cure/i;

function cardsOf(sessions: StudySession[], goal = 600, today = TODAY): InsightCard[] {
  return generateInsights({ sessions, weeklyGoalMinutes: goal }, today);
}

function blob(cards: InsightCard[]): string {
  return JSON.stringify(cards);
}

function expectClean(cards: InsightCard[], allowed: string[]): void {
  expect(cards.length).toBeLessThanOrEqual(3);
  const text = blob(cards);
  expect(text).not.toMatch(BANNED);
  for (const card of cards) {
    expect(card.evidence.length).toBeGreaterThan(0);
    expect(card.evidence.join(" ")).toMatch(/\d/);
  }
  const lower = text.toLowerCase();
  for (const name of ["biology", "zzyzx", "kapow"]) {
    if (!allowed.some((item) => item.toLowerCase().includes(name))) expect(lower).not.toContain(name);
  }
}

describe("sparse data", () => {
  it("QA-21: empty data returns no cards", () => {
    expect(cardsOf([])).toEqual([]);
  });

  it("one or two sessions return no fake cards", () => {
    const one = [makeSession({ subject: "Zorblax", date: shiftDays(TODAY, -8), selfReportedConfidence: 1, minutes: 40 })];
    expect(cardsOf(one)).toEqual([]);
    const two = [
      ...one,
      makeSession({
        subject: "Zorblax",
        date: shiftDays(TODAY, -9),
        selfReportedConfidence: 1,
        minutes: 40,
        createdAt: 2,
        id: "b",
      }),
    ];
    expect(cardsOf(two)).toEqual([]);
  });
});

describe("populated data", () => {
  it("a neglected low-confidence subject is named, and nobody else is invented", () => {
    const sessions = [10, 9, 8].map((ago, index) =>
      makeSession({
        subject: "Zorblax",
        date: shiftDays(TODAY, -ago),
        minutes: 40,
        selfReportedConfidence: 1,
        createdAt: index + 1,
        id: `z${index}`,
      }),
    );
    const cards = cardsOf(sessions, 600);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(3);
    expect(blob(cards)).toContain("Zorblax");
    expect(blob(cards)).not.toContain("Science");
    expect(blob(cards)).not.toContain("Biology");
    expect(blob(cards)).not.toMatch(BANNED);
    for (const card of cards) expect(card.evidence.join(" ")).toMatch(/\d/);
    expect(blob(cards)).toBe(blob(generateInsights({ sessions, weeklyGoalMinutes: 600 }, TODAY)));
  });

  it("an effort trap is named from real minutes", () => {
    const sessions = [0, 1, 2, 3].flatMap((ago) => [
      makeSession({
        subject: "Trap",
        date: shiftDays(TODAY, -ago),
        minutes: 100,
        selfReportedConfidence: 1,
        createdAt: ago + 1,
        id: `t${ago}`,
      }),
      makeSession({
        subject: "Easy",
        date: shiftDays(TODAY, -ago),
        minutes: 10,
        selfReportedConfidence: 5,
        createdAt: ago + 20,
        id: `e${ago}`,
      }),
    ]);
    const cards = cardsOf(sessions, 100);
    expect(cards.some((card) => card.kind === "effort_trap" || blob([card]).includes("Trap"))).toBe(true);
    expect(blob(cards)).toContain("Trap");
    expect(blob(cards)).not.toContain("Zorblax");
    expect(blob(cards)).not.toMatch(BANNED);
    expect(cards.length).toBeLessThanOrEqual(3);
  });

  it("middle confidence does not invent an effort trap", () => {
    const sessions = [0, 1, 2, 3].flatMap((ago) => [
      makeSession({
        subject: "Alpha",
        date: shiftDays(TODAY, -ago),
        minutes: 50,
        selfReportedConfidence: 3,
        createdAt: ago + 1,
        id: `a${ago}`,
      }),
      makeSession({
        subject: "Beta",
        date: shiftDays(TODAY, -ago),
        minutes: 20,
        selfReportedConfidence: 3,
        createdAt: ago + 10,
        id: `b${ago}`,
      }),
    ]);
    const cards = cardsOf(sessions, 10);
    expect(cards.every((card) => card.kind !== "effort_trap")).toBe(true);
    expect(blob(cards)).not.toMatch(BANNED);
  });

  it("never returns more than 3 cards", () => {
    const sessions = ["One", "Two", "Three", "Four", "Five", "Six"].flatMap((subject, subjectIndex) =>
      [12, 11, 10].map((ago, index) =>
        makeSession({
          subject,
          date: shiftDays(TODAY, -ago),
          minutes: 30,
          selfReportedConfidence: 1,
          createdAt: subjectIndex * 10 + index + 1,
          id: `${subject}-${ago}`,
        }),
      ),
    );
    const cards = cardsOf(sessions, 600);
    expect(cards.length).toBeLessThanOrEqual(3);
    expect(cards.length).toBeGreaterThan(0);
    expectClean(cards, ["One", "Two", "Three", "Four", "Five", "Six"]);
  });

  it("is deterministic when the session list is shuffled", () => {
    const sessions = [8, 7, 6, 2, 1, 0].map((ago, index) =>
      makeSession({
        subject: index < 3 ? "History" : "Physics",
        date: shiftDays(TODAY, -ago),
        minutes: index < 3 ? 20 : 90,
        selfReportedConfidence: index < 3 ? 2 : 1,
        createdAt: index + 1,
        id: `s${index}`,
      }),
    );
    const first = cardsOf(sessions);
    const second = cardsOf([...sessions].reverse());
    expect(second).toEqual(first);
  });
});

describe("sample data insights", () => {
  it("produces at most 3 sensible cards from the sample subjects", () => {
    const sessions = buildSampleSessions(TODAY, new Date(2026, 11, 18, 12, 0, 0));
    const cards = cardsOf(sessions, 600);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(3);
    const text = blob(cards);
    expect(text).toContain("History");
    expect(text).toContain("Physics");
    for (const stranger of ["Biology", "Zorblax", "Science", "English"]) expect(text).not.toContain(stranger);
    expect(text).not.toMatch(BANNED);
    for (const card of cards) {
      expect(card.evidence.join(" ")).toMatch(/\d/);
      const named = ["Mathematics", "Physics", "Chemistry", "History", "Literature"];
      for (const name of named) {
        if (text.includes(name)) expect(sessions.some((session) => session.subject === name)).toBe(true);
      }
    }
    expect(text).toBe(blob(cardsOf(sessions, 600)));
  });
});

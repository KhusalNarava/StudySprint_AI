import { describe, expect, it } from "vitest";
import {
  hoursToMinutes,
  makeSubjectKey,
  normalizeSubjectText,
  validateStudyEntry,
  validateWeeklyGoalHours,
} from "@/lib/schemas";
import { TODAY } from "./support";

const base = {
  date: TODAY,
  subject: "Physics",
  topic: "Optics",
  minutes: 45,
  confidence: 3,
};

function entry(overrides: Record<string, unknown>) {
  return validateStudyEntry({ ...base, ...overrides }, TODAY);
}

describe("study entry validation", () => {
  it("saves a valid entry and keeps the subject's own capitals", () => {
    const result = entry({ subject: "  Physics  ", topic: "  Optics  " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.date).toBe(TODAY);
    expect(result.data.subject).toBe("Physics");
    expect(result.data.topic).toBe("Optics");
    expect(result.data.minutes).toBe(45);
    expect(result.data.confidence).toBe(3);
  });

  it("rejects blank subjects, keeps 60 characters, and rejects 61", () => {
    expect(entry({ subject: "" }).ok).toBe(false);
    expect(entry({ subject: "   " }).ok).toBe(false);
    expect(entry({ subject: "\t\n" }).ok).toBe(false);
    const sixty = "é".repeat(60);
    const saved = entry({ subject: sixty });
    expect(saved.ok).toBe(true);
    if (saved.ok) expect(saved.data.subject).toBe(sixty);
    expect(entry({ subject: "a".repeat(61) }).ok).toBe(false);
    expect(entry({ subject: `${" ".repeat(5)}${"b".repeat(60)}` }).ok).toBe(true);
    expect(entry({ subject: "Algebra 📚" }).ok).toBe(true);
  });

  it("builds one key from trim, collapsed spaces, and lower case", () => {
    expect(makeSubjectKey("  Physics  ")).toBe("physics");
    expect(makeSubjectKey("PHYSICS")).toBe("physics");
    expect(makeSubjectKey("Data   Structures")).toBe("data structures");
    expect(makeSubjectKey(" data structures ")).toBe("data structures");
    expect(makeSubjectKey("Algebra 📚")).toBe(makeSubjectKey("algebra 📚"));
    const normalized = normalizeSubjectText("  Data   Structures ");
    expect(makeSubjectKey(normalized)).toBe("data structures");
    expect(normalized.toLowerCase()).toContain("data");
    expect(normalized).not.toBe(normalized.toLowerCase());
  });

  it("treats topic as optional and caps it at 100 characters", () => {
    const missing = entry({ topic: undefined });
    expect(missing.ok).toBe(true);
    if (missing.ok) expect(missing.data.topic).toBe("");
    const blank = entry({ topic: "   " });
    expect(blank.ok).toBe(true);
    if (blank.ok) expect(blank.data.topic).toBe("");
    const hundred = entry({ topic: "t".repeat(100) });
    expect(hundred.ok).toBe(true);
    expect(entry({ topic: "t".repeat(101) }).ok).toBe(false);
  });

  it("accepts whole minutes from 1 to 1440 and rejects the rest", () => {
    const accepted: Array<[unknown, number]> = [
      [1, 1],
      [1440, 1440],
      ["45", 45],
      [" 45 ", 45],
      [1e3, 1000],
      [0x10, 16],
    ];
    for (const [value, minutes] of accepted) {
      const result = entry({ minutes: value });
      expect(result.ok, String(value)).toBe(true);
      if (result.ok) expect(result.data.minutes).toBe(minutes);
    }
    for (const value of [0, -1, 1441, 45.5, "45.5", "", "   ", NaN, Infinity, -Infinity]) {
      expect(entry({ minutes: value }).ok, String(value)).toBe(false);
    }
  });

  it("accepts confidence 1 through 5 only", () => {
    for (const value of [1, 5, "1", "5", " 3 "]) {
      const result = entry({ confidence: value });
      expect(result.ok, String(value)).toBe(true);
    }
    for (const value of [0, 6, 2.5, "2.5", null, "", "6"]) {
      expect(entry({ confidence: value }).ok, String(value)).toBe(false);
    }
  });

  it("rejects future dates, impossible dates, and dates before 2020-01-01", () => {
    expect(entry({ date: "2026-12-19" }).ok).toBe(false);
    expect(entry({ date: TODAY }).ok).toBe(true);
    expect(entry({ date: "2026-12-17" }).ok).toBe(true);
    expect(entry({ date: "2026-02-30" }).ok).toBe(false);
    expect(entry({ date: "2025-02-29" }).ok).toBe(false);
    expect(entry({ date: "2024-02-29" }).ok).toBe(true);
    expect(entry({ date: "2026-13-01" }).ok).toBe(false);
    expect(entry({ date: "2026-00-10" }).ok).toBe(false);
    expect(entry({ date: "2026-1-5" }).ok).toBe(false);
    expect(entry({ date: "2026-01-05T00:00:00Z" }).ok).toBe(false);
    expect(entry({ date: "" }).ok).toBe(false);
    expect(entry({ date: "   " }).ok).toBe(false);
    expect(entry({ date: "2019-12-31" }).ok).toBe(false);
    const first = entry({ date: "2020-01-01" });
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.data.date).toBe("2020-01-01");
    const spaced = entry({ date: " 2026-12-18 " });
    expect(spaced.ok).toBe(true);
    if (spaced.ok) expect(spaced.data.date).toBe(TODAY);
  });

  it("does not let prototype keys become fields or pollute objects", () => {
    const payload = {
      ...base,
      __proto__: { polluted: "yes" },
      constructor: { prototype: { pollutedCtor: "yes" } },
    };
    const result = validateStudyEntry(payload, TODAY);
    expect(result.ok).toBe(true);
    expect(({} as { polluted?: string }).polluted).toBeUndefined();
    expect((Object.prototype as { pollutedCtor?: string }).pollutedCtor).toBeUndefined();
  });
});

describe("weekly goal hours", () => {
  it("stores 10 hours as 600 minutes and keeps the ends of the range", () => {
    expect(hoursToMinutes(10)).toBe(600);
    expect(hoursToMinutes(0.5)).toBe(30);
    expect(hoursToMinutes(10.5)).toBe(630);
    expect(hoursToMinutes(168)).toBe(10080);
    expect(hoursToMinutes(0.01)).toBe(1);
    expect(hoursToMinutes(0)).toBeNull();
    expect(hoursToMinutes(-1)).toBeNull();
    expect(hoursToMinutes(168.01)).toBeNull();
    expect(hoursToMinutes(0.001)).toBeNull();
    expect(hoursToMinutes(Number.NaN)).toBeNull();
    expect(hoursToMinutes(Number.POSITIVE_INFINITY)).toBeNull();

    expect(validateWeeklyGoalHours(10)).toEqual({ ok: true, data: 600 });
    expect(validateWeeklyGoalHours("10")).toEqual({ ok: true, data: 600 });
    expect(validateWeeklyGoalHours(" 10.5 ")).toEqual({ ok: true, data: 630 });
    expect(validateWeeklyGoalHours(168)).toEqual({ ok: true, data: 10080 });
    expect(validateWeeklyGoalHours("168")).toEqual({ ok: true, data: 10080 });
    expect(validateWeeklyGoalHours(0).ok).toBe(false);
    expect(validateWeeklyGoalHours("0").ok).toBe(false);
    expect(validateWeeklyGoalHours(-4).ok).toBe(false);
    expect(validateWeeklyGoalHours("168.01").ok).toBe(false);
    expect(validateWeeklyGoalHours("ten").ok).toBe(false);
    expect(validateWeeklyGoalHours("").ok).toBe(false);
    expect(validateWeeklyGoalHours("  ").ok).toBe(false);
  });
});

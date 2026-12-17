import { describe, expect, it } from "vitest";
import {
  ConfidenceSchema,
  ExamProfileSchema,
  StudySprintStateSchema,
  hoursToMinutes,
  makeSubjectKey,
  minutesToHoursLabel,
  validateExamProfile,
  validateStudyEntry,
  validateWeeklyGoalHours,
} from "../lib/schemas";
import { createInitialState } from "../lib/storage";
import { makeSession } from "./helpers";

const TODAY = "2026-12-18";
const valid = { date: "2026-12-18", subject: "Biology", topic: "Cells", minutes: 45, confidence: 4 };

function errorsFor(input: unknown): Record<string, string> {
  const result = validateStudyEntry(input, TODAY);
  if (result.ok) throw new Error("expected validation to fail");
  return result.errors;
}

describe("validateStudyEntry: valid input", () => {
  it("accepts a complete entry", () => {
    expect(validateStudyEntry(valid, TODAY)).toEqual({ ok: true, data: valid });
  });

  it("trims and collapses text, and treats topic as optional", () => {
    const result = validateStudyEntry({ ...valid, subject: "  Organic   Chemistry ", topic: undefined }, TODAY);
    expect(result).toEqual({ ok: true, data: { ...valid, subject: "Organic Chemistry", topic: "" } });
  });

  it("accepts boundary values", () => {
    expect(validateStudyEntry({ ...valid, minutes: 1 }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, minutes: 1440 }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, confidence: 1 }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, confidence: 5 }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, date: "2020-01-01" }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, date: "2024-02-29" }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, subject: "a".repeat(60) }, TODAY).ok).toBe(true);
    expect(validateStudyEntry({ ...valid, topic: "b".repeat(100) }, TODAY).ok).toBe(true);
  });

  it("accepts whole numbers typed into a form as text", () => {
    const result = validateStudyEntry({ ...valid, minutes: " 90 ", confidence: "3" }, TODAY);
    expect(result).toEqual({ ok: true, data: { ...valid, minutes: 90, confidence: 3 } });
  });
});

describe("validateStudyEntry: minutes", () => {
  it.each([0, -1, -45, 1441, 99999])("rejects %s with the range message", (minutes) => {
    expect(errorsFor({ ...valid, minutes }).minutes).toBe("Enter minutes between 1 and 1440.");
  });

  it.each([45.5, 0.1, "45.5", "1."])("rejects decimal %s", (minutes) => {
    expect(errorsFor({ ...valid, minutes }).minutes).toBe("Minutes must be a whole number with no decimals.");
  });

  it.each([Number.NaN, Infinity, -Infinity, "abc", "12abc", "1e3", "0x10", {}, [], true])(
    "rejects non-numeric %s",
    (minutes) => {
      expect(errorsFor({ ...valid, minutes }).minutes).toBe("Enter minutes as a whole number, for example 45.");
    },
  );

  it.each([undefined, null, "", "   "])("asks for minutes when %s", (minutes) => {
    expect(errorsFor({ ...valid, minutes }).minutes).toBe("Enter the minutes you studied.");
  });

  it("rejects numeric strings outside the range", () => {
    expect(errorsFor({ ...valid, minutes: "0" }).minutes).toBe("Enter minutes between 1 and 1440.");
    expect(errorsFor({ ...valid, minutes: "-5" }).minutes).toBe("Enter minutes between 1 and 1440.");
    expect(errorsFor({ ...valid, minutes: "1441" }).minutes).toBe("Enter minutes between 1 and 1440.");
  });
});

describe("validateStudyEntry: date", () => {
  it("rejects impossible dates", () => {
    expect(errorsFor({ ...valid, date: "2026-02-30" }).date).toMatch(/real calendar date/);
    expect(errorsFor({ ...valid, date: "2025-02-29" }).date).toMatch(/real calendar date/);
    expect(errorsFor({ ...valid, date: "2026-13-01" }).date).toMatch(/real calendar date/);
    expect(errorsFor({ ...valid, date: "18/12/2026" }).date).toMatch(/real calendar date/);
  });

  it("rejects future dates but accepts today", () => {
    expect(errorsFor({ ...valid, date: "2026-12-19" }).date).toBe("The date cannot be in the future.");
    expect(validateStudyEntry({ ...valid, date: "2026-12-18" }, TODAY).ok).toBe(true);
  });

  it("rejects dates before 2020-01-01", () => {
    expect(errorsFor({ ...valid, date: "2019-12-31" }).date).toBe("Dates before 1 January 2020 are not supported.");
  });

  it("asks for a date when it is missing", () => {
    expect(errorsFor({ ...valid, date: "" }).date).toBe("Choose a date.");
    expect(errorsFor({ ...valid, date: undefined }).date).toBe("Choose a date.");
    expect(errorsFor({ ...valid, date: 20261218 }).date).toBe("Choose a date.");
  });

  it("uses the injected today for the future check", () => {
    expect(validateStudyEntry({ ...valid, date: "2026-12-19" }, "2026-12-19").ok).toBe(true);
  });
});

describe("validateStudyEntry: subject, topic, confidence", () => {
  it("rejects blank and over-long subjects", () => {
    expect(errorsFor({ ...valid, subject: "" }).subject).toBe("Enter a subject.");
    expect(errorsFor({ ...valid, subject: "   " }).subject).toBe("Enter a subject.");
    expect(errorsFor({ ...valid, subject: undefined }).subject).toBe("Enter a subject.");
    expect(errorsFor({ ...valid, subject: 42 }).subject).toBe("Enter a subject.");
    expect(errorsFor({ ...valid, subject: "a".repeat(61) }).subject).toBe("Subject must be 60 characters or fewer.");
  });

  it("rejects an over-long or non-text topic", () => {
    expect(errorsFor({ ...valid, topic: "b".repeat(101) }).topic).toBe("Topic must be 100 characters or fewer.");
    expect(errorsFor({ ...valid, topic: 5 }).topic).toBe("Topic must be text.");
  });

  it.each([0, 6, -1, 2.5, "x", "", null, undefined, Number.NaN])("rejects confidence %s", (confidence) => {
    expect(errorsFor({ ...valid, confidence }).confidence).toBe("Choose a confidence rating from 1 to 5.");
  });

  it("reports every bad field at once, keyed by field", () => {
    const errors = errorsFor({ date: "2026-02-30", subject: "", topic: "x".repeat(101), minutes: 0, confidence: 9 });
    expect(Object.keys(errors).sort()).toEqual(["confidence", "date", "minutes", "subject", "topic"]);
  });

  it("rejects non-object input without throwing", () => {
    for (const input of [null, undefined, "text", 5, []]) {
      expect(validateStudyEntry(input, TODAY).ok).toBe(false);
    }
  });

  it("ignores prototype-pollution style keys", () => {
    const input = JSON.parse('{"__proto__": {"polluted": true}, "date": "2026-12-18", "subject": "A", "minutes": 5, "confidence": 3}');
    const result = validateStudyEntry(input, TODAY);
    expect(result.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("ConfidenceSchema", () => {
  it("accepts only integers 1 to 5", () => {
    for (const ok of [1, 2, 3, 4, 5]) expect(ConfidenceSchema.safeParse(ok).success).toBe(true);
    for (const bad of [0, 6, 2.5, "3", null]) expect(ConfidenceSchema.safeParse(bad).success).toBe(false);
  });
});

describe("weekly goal helpers", () => {
  it("converts hours to whole minutes", () => {
    expect(hoursToMinutes(10)).toBe(600);
    expect(hoursToMinutes(1.5)).toBe(90);
    expect(hoursToMinutes(0.25)).toBe(15);
    expect(hoursToMinutes(168)).toBe(10080);
    expect(hoursToMinutes(0.0167)).toBe(1);
    expect(hoursToMinutes(1.3333)).toBe(80);
  });

  it("rejects zero, negative, too large, and non-finite hours", () => {
    for (const bad of [0, -1, 168.01, 169, 1000, Number.NaN, Infinity, 0.001]) {
      expect(hoursToMinutes(bad)).toBeNull();
    }
  });

  it("validates typed hours with a clear message", () => {
    expect(validateWeeklyGoalHours("10")).toEqual({ ok: true, data: 600 });
    expect(validateWeeklyGoalHours(" 7.5 ")).toEqual({ ok: true, data: 450 });
    expect(validateWeeklyGoalHours(12)).toEqual({ ok: true, data: 720 });
    for (const bad of ["", "abc", "-2", "0", "169", "1e2", null, undefined, "10h"]) {
      expect(validateWeeklyGoalHours(bad)).toEqual({
        ok: false,
        errors: { weeklyGoal: "Enter hours greater than 0 and at most 168." },
      });
    }
  });

  it("formats minutes as a readable label", () => {
    expect(minutesToHoursLabel(600)).toBe("10 h");
    expect(minutesToHoursLabel(90)).toBe("1 h 30 min");
    expect(minutesToHoursLabel(45)).toBe("45 min");
    expect(minutesToHoursLabel(0)).toBe("0 min");
    expect(minutesToHoursLabel(61)).toBe("1 h 1 min");
  });
});

describe("makeSubjectKey", () => {
  it("trims, collapses whitespace, and lower-cases", () => {
    expect(makeSubjectKey("  Organic   CHEMISTRY ")).toBe("organic chemistry");
    expect(makeSubjectKey("Math")).toBe(makeSubjectKey("math "));
  });
});

describe("ExamProfileSchema", () => {
  const profile = createInitialState().examProfile;

  it("accepts the disabled default and a complete profile", () => {
    expect(ExamProfileSchema.safeParse(profile).success).toBe(true);
    const full = { ...profile, enabled: true, examName: "Final", examDate: "2027-03-01", targetOutcome: "98 percentile" };
    expect(ExamProfileSchema.safeParse(full).success).toBe(true);
    expect(ExamProfileSchema.safeParse({ ...full, examDate: null }).success).toBe(true);
  });

  it("reports field-level errors", () => {
    const result = validateExamProfile({
      ...profile,
      enabled: true,
      examName: "Final",
      examDate: "2027-02-30",
      intensity: "extreme",
      dailyAvailableMinutes: 0,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(["dailyAvailableMinutes", "examDate", "intensity"]);
    }
  });

  it("requires a name once the profile is enabled", () => {
    const result = validateExamProfile({ ...profile, enabled: true, examName: "  " });
    expect(result).toEqual({ ok: false, errors: { examName: "Enter a name for the exam." } });
    expect(validateExamProfile({ ...profile, enabled: false, examName: "" }).ok).toBe(true);
  });

  it("bounds text and daily minutes", () => {
    expect(ExamProfileSchema.safeParse({ ...profile, examName: "x".repeat(101) }).success).toBe(false);
    expect(ExamProfileSchema.safeParse({ ...profile, dailyAvailableMinutes: 1441 }).success).toBe(false);
    expect(ExamProfileSchema.safeParse({ ...profile, dailyAvailableMinutes: 1.5 }).success).toBe(false);
  });
});

describe("StudySprintStateSchema", () => {
  it("accepts the initial state", () => {
    expect(StudySprintStateSchema.safeParse(createInitialState()).success).toBe(true);
  });

  it("rejects wrong version, bad goals, and duplicate session ids", () => {
    const base = createInitialState();
    expect(StudySprintStateSchema.safeParse({ ...base, schemaVersion: 2 }).success).toBe(false);
    expect(StudySprintStateSchema.safeParse({ ...base, weeklyGoalMinutes: 0 }).success).toBe(false);
    expect(StudySprintStateSchema.safeParse({ ...base, weeklyGoalMinutes: 10081 }).success).toBe(false);
    const dup = makeSession({ id: "same" });
    expect(StudySprintStateSchema.safeParse({ ...base, sessions: [dup, { ...dup }] }).success).toBe(false);
  });

  it("rejects sessions with bad dates, minutes, or a subjectKey that does not match", () => {
    const base = createInitialState();
    const bad = [
      makeSession({ date: "2026-02-30" }),
      makeSession({ minutes: 0 }),
      makeSession({ minutes: 1.5 }),
      makeSession({ subjectKey: "tampered" }),
    ];
    for (const session of bad) {
      expect(StudySprintStateSchema.safeParse({ ...base, sessions: [session] }).success).toBe(false);
    }
    expect(StudySprintStateSchema.safeParse({ ...base, sessions: [makeSession()] }).success).toBe(true);
  });

  it("bounds plan history to 10", () => {
    const base = createInitialState();
    const plan = {
      id: "p",
      mode: "standard" as const,
      generatedAt: 1,
      planningStartDate: "2026-12-18",
      planningEndDate: "2026-12-24",
      summary: "s",
      items: [],
      basedOnSessionIds: [],
    };
    const history = Array.from({ length: 11 }, (_, i) => ({ ...plan, id: `p${i}` }));
    expect(StudySprintStateSchema.safeParse({ ...base, planHistory: history.slice(0, 10) }).success).toBe(true);
    expect(StudySprintStateSchema.safeParse({ ...base, planHistory: history }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  DIGEST_MAX_SUBJECTS,
  DIGEST_MAX_TEXT_LENGTH,
  DIGEST_MAX_TOPICS_PER_SUBJECT,
  DIGEST_MAX_WEAKNESSES,
  buildContextDigest,
} from "../lib/context-digest";
import { buildSampleSessions } from "../lib/sample-data";
import { createInitialState } from "../lib/storage";
import type { AdaptivePlan, StudySprintState, WeaknessNote } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-18";
const NOW = new Date(2026, 11, 18, 12, 0, 0);

function note(id: string, over: Partial<WeaknessNote> = {}): WeaknessNote {
  return { id, subject: "Math", topic: "Limits", note: "Confuses epsilon and delta", source: "student", createdAt: 1, ...over };
}

function withState(over: Partial<StudySprintState>): StudySprintState {
  return { ...createInitialState(), ...over };
}

describe("buildContextDigest: empty and minimal", () => {
  it("works with no sessions and no exam profile", () => {
    const digest = buildContextDigest(createInitialState(), TODAY, NOW);
    expect(digest).toEqual({
      generatedAt: NOW.getTime(),
      today: TODAY,
      weeklyGoalMinutes: 600,
      weeklyLoggedMinutes: 0,
      remainingGoalMinutes: 600,
      subjectBreakdown: [],
      activeWeaknesses: [],
    });
    expect(digest.weakestSubject).toBeUndefined();
    expect(digest.examProfile).toBeUndefined();
    expect(digest.currentPlanSummary).toBeUndefined();
  });

  it("omits the exam profile while it is disabled", () => {
    const state = withState({ examProfile: { ...createInitialState().examProfile, examName: "Hidden", examDate: "2027-01-01" } });
    expect(buildContextDigest(state, TODAY, NOW).examProfile).toBeUndefined();
  });
});

describe("buildContextDigest: totals and subjects", () => {
  const state = withState({
    weeklyGoalMinutes: 300,
    sessions: [
      makeSession({ subject: "Math", topic: "Limits", date: "2026-12-18", minutes: 60, selfReportedConfidence: 4 }),
      makeSession({ subject: "Math", topic: "Limits", date: "2026-12-17", minutes: 40, selfReportedConfidence: 2, verifiedConfidence: 1 }),
      makeSession({ subject: "Art", topic: "", date: "2026-12-12", minutes: 20, selfReportedConfidence: 5 }),
      makeSession({ subject: "Art", topic: "Color", date: "2026-12-11", minutes: 500, selfReportedConfidence: 5 }),
      makeSession({ subject: "History", topic: "Wars", date: "2026-12-01", minutes: 30, selfReportedConfidence: 2 }),
    ],
  });
  const digest = buildContextDigest(state, TODAY, NOW);

  it("reports 7-day totals and the goal gap using the rolling window", () => {
    expect(digest.weeklyLoggedMinutes).toBe(120);
    expect(digest.weeklyGoalMinutes).toBe(300);
    expect(digest.remainingGoalMinutes).toBe(180);
  });

  it("breaks down every subject, including those not studied this week", () => {
    const names = digest.subjectBreakdown.map((s) => s.subject);
    expect(names).toEqual(["Math", "Art", "History"]);
  });

  it("uses window minutes, effective confidence, and days inactive from the full history", () => {
    const [math, art, history] = digest.subjectBreakdown;
    expect(math).toMatchObject({ minutes: 100, averageConfidence: 2.5, lastStudiedDate: "2026-12-18", daysInactive: 0 });
    expect(art).toMatchObject({ minutes: 20, averageConfidence: 5, lastStudiedDate: "2026-12-12", daysInactive: 6 });
    expect(history).toMatchObject({ minutes: 0, averageConfidence: 2, lastStudiedDate: "2026-12-01", daysInactive: 17 });
  });

  it("lists topics with effective confidence, weakest first", () => {
    expect(digest.subjectBreakdown[0].topics).toEqual([{ topic: "Limits", effectiveConfidence: 2.5 }]);
    expect(digest.subjectBreakdown[1].topics).toEqual([{ topic: "Color", effectiveConfidence: 5 }]);
  });

  it("includes the weakest subject of the rolling window", () => {
    expect(digest.weakestSubject).toEqual({ subject: "Math", averageConfidence: 2.5 });
  });
});

describe("buildContextDigest: exam, weaknesses, plan", () => {
  const plan: AdaptivePlan = {
    id: "plan-secret-id",
    mode: "rebalanced",
    generatedAt: 1,
    planningStartDate: "2026-12-18",
    planningEndDate: "2026-12-24",
    summary: "Focus on limits first.",
    basedOnSessionIds: ["sess-secret-id"],
    items: [
      { id: "i1", date: TODAY, subject: "Math", topic: "", recommendedMinutes: 30, method: "rebuild", reason: "r", status: "completed", createdAt: 1 },
      { id: "i2", date: TODAY, subject: "Math", topic: "", recommendedMinutes: 30, method: "rebuild", reason: "r", status: "planned", createdAt: 1 },
    ],
  };
  const exam = {
    enabled: true,
    examName: "Mock exam",
    examDate: "2026-12-28",
    targetOutcome: "90 percent",
    intensity: "intensive" as const,
    dailyAvailableMinutes: 150,
    weaknessNotes: [
      note("n-secret-1"),
      note("n-secret-2", { subject: " math ", topic: "limits", note: "CONFUSES epsilon and delta", createdAt: 2 }),
      note("n3", { topic: "Series", note: "Forgets convergence tests", createdAt: 3 }),
      note("n4", { note: "Already fixed", resolvedAt: 9 }),
    ],
  };
  const state = withState({ examProfile: exam, activePlan: plan });
  const digest = buildContextDigest(state, TODAY, NOW);

  it("includes the exam profile with days remaining", () => {
    expect(digest.examProfile).toEqual({
      examName: "Mock exam",
      examDate: "2026-12-28",
      daysRemaining: 10,
      targetOutcome: "90 percent",
      intensity: "intensive",
      dailyAvailableMinutes: 150,
    });
  });

  it("gives null days remaining when no exam date is set, and negative once passed", () => {
    const none = buildContextDigest(withState({ examProfile: { ...exam, examDate: null } }), TODAY, NOW);
    expect(none.examProfile?.daysRemaining).toBeNull();
    const past = buildContextDigest(withState({ examProfile: { ...exam, examDate: "2026-12-15" } }), TODAY, NOW);
    expect(past.examProfile?.daysRemaining).toBe(-3);
  });

  it("includes only unresolved, de-duplicated weaknesses, newest first", () => {
    expect(digest.activeWeaknesses).toEqual([
      { subject: "Math", topic: "Series", note: "Forgets convergence tests" },
      { subject: " math ".trim(), topic: "limits", note: "CONFUSES epsilon and delta" },
    ]);
  });

  it("summarizes the current plan with progress", () => {
    expect(digest.currentPlanSummary).toBe("rebalanced plan 2026-12-18 to 2026-12-24, 1/2 done. Focus on limits first.");
  });

  it("never contains ids", () => {
    const text = JSON.stringify(digest);
    for (const id of ["n-secret-1", "n-secret-2", "plan-secret-id", "sess-secret-id"]) {
      expect(text).not.toContain(id);
    }
    const withSession = buildContextDigest(withState({ sessions: [makeSession({ id: "session-secret-id" })] }), TODAY, NOW);
    expect(JSON.stringify(withSession)).not.toContain("session-secret-id");
    expect(JSON.stringify(withSession)).not.toMatch(/"id"/);
  });
});

describe("buildContextDigest: caps", () => {
  it("caps subjects, topics per subject, weaknesses, and string lengths", () => {
    const sessions = [
      ...Array.from({ length: 20 }, (_, i) => makeSession({ subject: `Subject ${String(i).padStart(2, "0")}`, date: TODAY, minutes: 10 + i })),
      ...Array.from({ length: 9 }, (_, i) =>
        makeSession({ subject: "Topic Heavy", topic: `Topic ${i}`, date: TODAY, minutes: 500 }),
      ),
      makeSession({ subject: "Long".padEnd(60, "x"), topic: "t".repeat(100), date: TODAY, minutes: 999 }),
    ];
    const notes = Array.from({ length: 25 }, (_, i) =>
      note(`n${i}`, { subject: "S".repeat(60), topic: "T".repeat(100), note: `${"N".repeat(400)} ${i}`, createdAt: i }),
    );
    const digest = buildContextDigest(
      withState({ sessions, examProfile: { ...createInitialState().examProfile, weaknessNotes: notes } }),
      TODAY,
      NOW,
    );
    expect(digest.subjectBreakdown).toHaveLength(DIGEST_MAX_SUBJECTS);
    const heavy = digest.subjectBreakdown.find((s) => s.subject === "Topic Heavy");
    expect(heavy?.topics).toHaveLength(DIGEST_MAX_TOPICS_PER_SUBJECT);
    expect(digest.activeWeaknesses).toHaveLength(DIGEST_MAX_WEAKNESSES);
    for (const w of digest.activeWeaknesses) {
      expect(w.note.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      expect(w.subject.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      expect(w.topic.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
    }
    for (const s of digest.subjectBreakdown) {
      expect(s.subject.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      for (const t of s.topics) expect(t.topic.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
    }
  });

  it("clips long exam and plan text", () => {
    const state = withState({
      examProfile: {
        ...createInitialState().examProfile,
        enabled: true,
        examName: "E".repeat(100),
        targetOutcome: "G".repeat(100),
      },
      activePlan: {
        id: "p",
        mode: "standard",
        generatedAt: 1,
        planningStartDate: TODAY,
        planningEndDate: TODAY,
        summary: "S".repeat(900),
        items: [],
        basedOnSessionIds: [],
      },
    });
    const digest = buildContextDigest(state, TODAY, NOW);
    expect(digest.examProfile!.examName.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
    expect(digest.currentPlanSummary!.length).toBeLessThanOrEqual(240);
  });
});

describe("buildContextDigest: general properties", () => {
  it("is pure: does not mutate its input and is JSON serializable", () => {
    const state = deepFreeze(withState({ sessions: buildSampleSessions(TODAY, NOW) }));
    const digest = buildContextDigest(state, TODAY, NOW);
    expect(JSON.parse(JSON.stringify(digest))).toEqual(digest);
    expect(buildContextDigest(state, TODAY, NOW)).toEqual(digest);
  });

  it("describes the sample data: weakest subject and an inactive subject", () => {
    const digest = buildContextDigest(withState({ sessions: buildSampleSessions(TODAY, NOW) }), TODAY, NOW);
    expect(digest.weakestSubject!.averageConfidence).toBeLessThanOrEqual(2.5);
    expect(digest.subjectBreakdown.some((s) => s.daysInactive >= 3)).toBe(true);
    expect(digest.weeklyLoggedMinutes).toBeGreaterThan(0);
  });

  it("uses the injected time, not the clock", () => {
    const a = buildContextDigest(createInitialState(), TODAY, new Date(1_000));
    expect(a.generatedAt).toBe(1_000);
  });
});

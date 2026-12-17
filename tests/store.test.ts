import { describe, expect, it } from "vitest";
import { buildSampleSessions } from "../lib/sample-data";
import { makeSubjectKey, type StudyAction, createSession, generateId, reduce } from "../lib/store";
import { sortHistory, weakestSubject, weeklyLoggedMinutes, weeklyProgress, minutesBySubject } from "../lib/selectors";
import { createInitialState } from "../lib/storage";
import type { AdaptivePlan, StudySession, StudySprintState, WeaknessNote } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const NOW = new Date(2026, 11, 18, 10, 0, 0);
const TODAY = "2026-12-18";

function stateWith(...sessions: StudySession[]): StudySprintState {
  return { ...createInitialState(), sessions };
}

function run(state: StudySprintState, action: StudyAction, now: Date = NOW): StudySprintState {
  return reduce(deepFreeze(structuredClone(state)), deepFreeze(structuredClone(action)), now);
}

function makePlan(id: string, overrides: Partial<AdaptivePlan> = {}): AdaptivePlan {
  return {
    id,
    mode: "standard",
    generatedAt: 1,
    planningStartDate: "2026-12-18",
    planningEndDate: "2026-12-24",
    summary: "A plan",
    items: [
      {
        id: `${id}_i1`,
        date: "2026-12-18",
        subject: "Subject A",
        topic: "T",
        recommendedMinutes: 30,
        method: "focused_drill",
        reason: "r",
        status: "planned",
        createdAt: 1,
      },
      {
        id: `${id}_i2`,
        date: "2026-12-19",
        subject: "Subject B",
        topic: "",
        recommendedMinutes: 45,
        method: "rebuild",
        reason: "r",
        status: "planned",
        createdAt: 1,
      },
    ],
    basedOnSessionIds: [],
    ...overrides,
  };
}

function makeNote(id: string, overrides: Partial<WeaknessNote> = {}): WeaknessNote {
  return { id, subject: "Subject A", topic: "T", note: "Mixes up signs", source: "student", createdAt: 1, ...overrides };
}

describe("immutability", () => {
  it("never mutates the input state or action, for every action type", () => {
    const base: StudySprintState = {
      ...stateWith(makeSession({ id: "a" }), makeSession({ id: "sample_001" })),
      activePlan: makePlan("p1"),
    };
    const actions: StudyAction[] = [
      { type: "ADD_SESSION", session: makeSession({ id: "new" }) },
      { type: "UPDATE_SESSION", sessionId: "a", patch: { minutes: 99 } },
      { type: "DELETE_SESSION", sessionId: "a" },
      { type: "RESTORE_SESSION", session: makeSession({ id: "back" }) },
      { type: "SET_WEEKLY_GOAL", minutes: 300 },
      { type: "SET_EXAM_PROFILE", profile: { ...base.examProfile, enabled: true, examName: "Final" } },
      { type: "SET_ACTIVE_PLAN", plan: makePlan("p2") },
      { type: "UPDATE_PLAN_ITEM_STATUS", planId: "p1", itemId: "p1_i1", status: "completed" },
      { type: "SAVE_WEAKNESS_NOTE", note: makeNote("n1") },
      { type: "APPLY_FEYNMAN_CALIBRATION", sessionId: "a", confidence: 2, note: "ok", auditAt: 5 },
      { type: "SET_FOCUS_TIMER_PREFERENCES", patch: { presetMinutes: 50 } },
      { type: "SET_PREFERENCES", patch: { analyticsWindowDays: 7 } },
      { type: "LOAD_SAMPLE_DATA", sessions: buildSampleSessions(TODAY, NOW) },
      { type: "REMOVE_SAMPLE_DATA" },
      { type: "CLEAR_ALL_DATA" },
    ];
    for (const action of actions) {
      // run() freezes deeply; any in-place write would throw a TypeError.
      expect(() => run(base, action)).not.toThrow();
    }
  });

  it("returns new objects when something changes", () => {
    const base = stateWith(makeSession({ id: "a" }));
    const next = run(base, { type: "SET_WEEKLY_GOAL", minutes: 300 });
    expect(next).not.toBe(base);
    expect(base.weeklyGoalMinutes).toBe(600);
  });

  it("returns the same state object for rejected actions", () => {
    const base = stateWith(makeSession({ id: "a" }));
    expect(reduce(base, { type: "DELETE_SESSION", sessionId: "missing" }, NOW)).toBe(base);
    expect(reduce(base, { type: "SET_WEEKLY_GOAL", minutes: 0 }, NOW)).toBe(base);
  });
});

describe("ADD_SESSION", () => {
  it("adds a valid session and updates derived totals at once", () => {
    const session = createSession(
      { date: TODAY, subject: "  New   Subject ", topic: " Topic ", minutes: 40, confidence: 4 },
      "x1",
      NOW,
    );
    const next = run(createInitialState(), { type: "ADD_SESSION", session });
    expect(next.sessions).toHaveLength(1);
    expect(next.sessions[0]).toMatchObject({ id: "x1", subject: "New Subject", subjectKey: "new subject", topic: "Topic" });
    expect(weeklyLoggedMinutes(next.sessions, TODAY)).toBe(40);
  });

  it("rejects invalid, future, duplicate-id, and tampered records", () => {
    const base = stateWith(makeSession({ id: "a" }));
    const bad: StudySession[] = [
      makeSession({ id: "b", minutes: 0 }),
      makeSession({ id: "b", minutes: 2.5 }),
      makeSession({ id: "b", date: "2026-02-30" }),
      makeSession({ id: "b", date: "2026-12-19" }),
      makeSession({ id: "b", subject: "   ", subjectKey: "" }),
      makeSession({ id: "a" }),
      { ...makeSession({ id: "b" }), selfReportedConfidence: 9 as never },
    ];
    for (const session of bad) {
      expect(reduce(base, { type: "ADD_SESSION", session }, NOW)).toBe(base);
    }
  });

  it("re-derives subjectKey so it cannot be set independently", () => {
    const session = makeSession({ id: "k", subject: "Math", subjectKey: "wrong" });
    const next = reduce(createInitialState(), { type: "ADD_SESSION", session }, NOW);
    expect(next.sessions[0].subjectKey).toBe("math");
  });
});

describe("UPDATE_SESSION", () => {
  const original = makeSession({ id: "a", subject: "Math", topic: "Old", minutes: 30, date: "2026-12-10", createdAt: 5, updatedAt: 5 });

  it("applies a valid edit, recomputes subjectKey and updatedAt, keeps id and createdAt", () => {
    const next = run(stateWith(original), {
      type: "UPDATE_SESSION",
      sessionId: "a",
      patch: { subject: "  Physical   SCIENCE ", minutes: 75, selfReportedConfidence: 2 },
    });
    expect(next.sessions[0]).toMatchObject({
      id: "a",
      subject: "Physical SCIENCE",
      subjectKey: "physical science",
      minutes: 75,
      selfReportedConfidence: 2,
      topic: "Old",
      createdAt: 5,
      updatedAt: NOW.getTime(),
    });
  });

  it("ignores attempts to change id, createdAt or subjectKey", () => {
    const next = run(stateWith(original), {
      type: "UPDATE_SESSION",
      sessionId: "a",
      patch: { id: "hijack", createdAt: 1, subjectKey: "other", minutes: 31 },
    });
    expect(next.sessions[0]).toMatchObject({ id: "a", createdAt: 5, subjectKey: "math", minutes: 31 });
  });

  it("refuses invalid patches and leaves the record exactly as it was", () => {
    const base = stateWith(original);
    const badPatches: Array<Partial<StudySession>> = [
      { minutes: 0 },
      { minutes: -5 },
      { minutes: 10.5 },
      { minutes: 1441 },
      { date: "2026-02-30" },
      { date: "2026-12-19" },
      { subject: "" },
      { subject: "x".repeat(61) },
      { topic: "y".repeat(101) },
      { selfReportedConfidence: 6 as never },
      { verifiedConfidence: 0 as never },
    ];
    for (const patch of badPatches) {
      const next = reduce(base, { type: "UPDATE_SESSION", sessionId: "a", patch }, NOW);
      expect(next).toBe(base);
      expect(next.sessions[0]).toEqual(original);
    }
  });

  it("returns the same state for an unknown id", () => {
    const base = stateWith(original);
    expect(reduce(base, { type: "UPDATE_SESSION", sessionId: "nope", patch: { minutes: 5 } }, NOW)).toBe(base);
  });

  it("an edit recalculates totals, weakest subject and progress through selectors", () => {
    const base = stateWith(
      makeSession({ id: "m", subject: "Math", date: TODAY, minutes: 60, selfReportedConfidence: 5 }),
      makeSession({ id: "p", subject: "Physics", date: TODAY, minutes: 60, selfReportedConfidence: 2 }),
    );
    expect(weakestSubject(base.sessions, TODAY)?.subject).toBe("Physics");
    expect(weeklyProgress(base, TODAY).loggedMinutes).toBe(120);

    const edited = run(base, { type: "UPDATE_SESSION", sessionId: "p", patch: { minutes: 20, selfReportedConfidence: 5 } });
    expect(weeklyProgress(edited, TODAY).loggedMinutes).toBe(80);
    expect(weakestSubject(edited.sessions, TODAY)?.averageConfidence).toBe(5);

    const moved = run(edited, { type: "UPDATE_SESSION", sessionId: "m", patch: { date: "2026-12-01" } });
    expect(weeklyLoggedMinutes(moved.sessions, TODAY)).toBe(20);
    expect(minutesBySubject(moved.sessions, TODAY).map((row) => row.subject)).toEqual(["Physics"]);
  });
});

describe("DELETE_SESSION and RESTORE_SESSION", () => {
  it("deletes, recalculates, and undo restores the session with its original id", () => {
    const keep = makeSession({ id: "k", date: TODAY, minutes: 50 });
    const gone = makeSession({ id: "g", date: TODAY, minutes: 70, createdAt: 900_000 });
    const base = stateWith(keep, gone);
    const deleted = run(base, { type: "DELETE_SESSION", sessionId: "g" });
    expect(deleted.sessions.map((s) => s.id)).toEqual(["k"]);
    expect(weeklyLoggedMinutes(deleted.sessions, TODAY)).toBe(50);

    const restored = run(deleted, { type: "RESTORE_SESSION", session: gone });
    expect(restored.sessions.map((s) => s.id).sort()).toEqual(["g", "k"]);
    expect(restored.sessions.find((s) => s.id === "g")).toEqual(gone);
    expect(weeklyLoggedMinutes(restored.sessions, TODAY)).toBe(120);
    expect(sortHistory(restored.sessions)[0].id).toBe("g"); // same date, newer createdAt
  });

  it("does not restore a session whose id already exists", () => {
    const base = stateWith(makeSession({ id: "a" }));
    expect(reduce(base, { type: "RESTORE_SESSION", session: makeSession({ id: "a" }) }, NOW)).toBe(base);
  });
});

describe("SET_WEEKLY_GOAL", () => {
  it("accepts integer minutes from 1 to 10080", () => {
    for (const minutes of [1, 600, 10080]) {
      expect(run(createInitialState(), { type: "SET_WEEKLY_GOAL", minutes }).weeklyGoalMinutes).toBe(minutes);
    }
  });

  it("rejects 0, negatives, decimals, too large, and NaN", () => {
    const base = createInitialState();
    for (const minutes of [0, -1, 1.5, 10081, Number.NaN, Infinity]) {
      expect(reduce(base, { type: "SET_WEEKLY_GOAL", minutes }, NOW)).toBe(base);
    }
  });

  it("changes the progress view at once", () => {
    const base = stateWith(makeSession({ date: TODAY, minutes: 300 }));
    expect(weeklyProgress(base, TODAY).percent).toBe(50);
    expect(weeklyProgress(run(base, { type: "SET_WEEKLY_GOAL", minutes: 300 }), TODAY).percent).toBe(100);
  });
});

describe("exam profile, plans, notes", () => {
  it("SET_EXAM_PROFILE validates and replaces the profile", () => {
    const base = createInitialState();
    const profile = { ...base.examProfile, enabled: true, examName: "Final", examDate: "2027-03-01", targetOutcome: "A grade" };
    expect(run(base, { type: "SET_EXAM_PROFILE", profile }).examProfile).toEqual(profile);
    expect(reduce(base, { type: "SET_EXAM_PROFILE", profile: { ...profile, examDate: "2027-02-30" } }, NOW)).toBe(base);
    expect(reduce(base, { type: "SET_EXAM_PROFILE", profile: { ...profile, dailyAvailableMinutes: 0 } }, NOW)).toBe(base);
  });

  it("SET_ACTIVE_PLAN moves the previous plan to history, bounded to 10", () => {
    let state = createInitialState();
    for (let i = 1; i <= 14; i += 1) {
      state = reduce(state, { type: "SET_ACTIVE_PLAN", plan: makePlan(`p${i}`) }, NOW);
    }
    expect(state.activePlan?.id).toBe("p14");
    expect(state.planHistory).toHaveLength(10);
    expect(state.planHistory[0].id).toBe("p13");
    expect(state.planHistory[9].id).toBe("p4");
  });

  it("SET_ACTIVE_PLAN with the same id replaces without adding history", () => {
    let state = reduce(createInitialState(), { type: "SET_ACTIVE_PLAN", plan: makePlan("p1") }, NOW);
    state = reduce(state, { type: "SET_ACTIVE_PLAN", plan: makePlan("p1", { summary: "Changed" }) }, NOW);
    expect(state.planHistory).toEqual([]);
    expect(state.activePlan?.summary).toBe("Changed");
  });

  it("SET_ACTIVE_PLAN rejects an invalid plan", () => {
    const base = createInitialState();
    const bad = makePlan("p", { planningStartDate: "2026-02-30" });
    expect(reduce(base, { type: "SET_ACTIVE_PLAN", plan: bad }, NOW)).toBe(base);
  });

  it("UPDATE_PLAN_ITEM_STATUS changes only the named item", () => {
    const base = reduce(createInitialState(), { type: "SET_ACTIVE_PLAN", plan: makePlan("p1") }, NOW);
    const next = run(base, { type: "UPDATE_PLAN_ITEM_STATUS", planId: "p1", itemId: "p1_i2", status: "completed" });
    expect(next.activePlan?.items.map((i) => i.status)).toEqual(["planned", "completed"]);
    expect(reduce(base, { type: "UPDATE_PLAN_ITEM_STATUS", planId: "zz", itemId: "p1_i2", status: "skipped" }, NOW)).toBe(base);
    expect(reduce(base, { type: "UPDATE_PLAN_ITEM_STATUS", planId: "p1", itemId: "p1_i2", status: "bogus" as never }, NOW)).toBe(base);
  });

  it("SAVE_WEAKNESS_NOTE adds, upserts by id, and de-duplicates active content", () => {
    let state = createInitialState();
    state = reduce(state, { type: "SAVE_WEAKNESS_NOTE", note: makeNote("n1") }, NOW);
    expect(state.examProfile.weaknessNotes).toHaveLength(1);

    const duplicate = makeNote("n2", { subject: " subject   a ", topic: "t", note: "MIXES UP SIGNS" });
    expect(reduce(state, { type: "SAVE_WEAKNESS_NOTE", note: duplicate }, NOW)).toBe(state);

    const resolved = reduce(state, { type: "SAVE_WEAKNESS_NOTE", note: makeNote("n1", { resolvedAt: 9 }) }, NOW);
    expect(resolved.examProfile.weaknessNotes).toHaveLength(1);
    expect(resolved.examProfile.weaknessNotes[0].resolvedAt).toBe(9);

    const again = reduce(resolved, { type: "SAVE_WEAKNESS_NOTE", note: duplicate }, NOW);
    expect(again.examProfile.weaknessNotes).toHaveLength(2);
  });

  it("SAVE_WEAKNESS_NOTE rejects blank or oversized notes and bounds the list at 50", () => {
    const base = createInitialState();
    expect(reduce(base, { type: "SAVE_WEAKNESS_NOTE", note: makeNote("n", { note: "  " }) }, NOW)).toBe(base);
    expect(reduce(base, { type: "SAVE_WEAKNESS_NOTE", note: makeNote("n", { note: "x".repeat(501) }) }, NOW)).toBe(base);
    let state = base;
    for (let i = 0; i < 60; i += 1) {
      state = reduce(state, { type: "SAVE_WEAKNESS_NOTE", note: makeNote(`n${i}`, { note: `note ${i}` }) }, NOW);
    }
    expect(state.examProfile.weaknessNotes).toHaveLength(50);
    expect(state.examProfile.weaknessNotes[0].id).toBe("n10");
    expect(state.examProfile.weaknessNotes[49].id).toBe("n59");
  });
});

describe("APPLY_FEYNMAN_CALIBRATION", () => {
  it("sets only verifiedConfidence, auditNote, and auditAt", () => {
    const session = makeSession({ id: "a", selfReportedConfidence: 5, updatedAt: 42 });
    const next = run(stateWith(session), {
      type: "APPLY_FEYNMAN_CALIBRATION",
      sessionId: "a",
      confidence: 2,
      note: "  Missed the second step  ",
      auditAt: 1234,
    });
    expect(next.sessions[0]).toEqual({ ...session, verifiedConfidence: 2, auditNote: "Missed the second step", auditAt: 1234 });
    expect(next.sessions[0].selfReportedConfidence).toBe(5);
  });

  it("effective confidence then follows the verified score, and a second audit replaces it", () => {
    const base = stateWith(makeSession({ id: "a", date: TODAY, selfReportedConfidence: 5 }));
    const first = run(base, { type: "APPLY_FEYNMAN_CALIBRATION", sessionId: "a", confidence: 2, note: "n", auditAt: 1 });
    expect(weakestSubject(first.sessions, TODAY)?.averageConfidence).toBe(2);
    const second = run(first, { type: "APPLY_FEYNMAN_CALIBRATION", sessionId: "a", confidence: 4, note: "n2", auditAt: 2 });
    expect(weakestSubject(second.sessions, TODAY)?.averageConfidence).toBe(4);
    expect(second.sessions[0].selfReportedConfidence).toBe(5);
  });

  it("rejects an unknown session, a bad confidence, a long note, or a bad timestamp", () => {
    const base = stateWith(makeSession({ id: "a" }));
    const attempts = [
      { sessionId: "zz", confidence: 3, note: "n", auditAt: 1 },
      { sessionId: "a", confidence: 0, note: "n", auditAt: 1 },
      { sessionId: "a", confidence: 3.5, note: "n", auditAt: 1 },
      { sessionId: "a", confidence: 3, note: "n".repeat(501), auditAt: 1 },
      { sessionId: "a", confidence: 3, note: "n", auditAt: -1 },
    ];
    for (const attempt of attempts) {
      const action = { type: "APPLY_FEYNMAN_CALIBRATION", ...attempt } as unknown as StudyAction;
      expect(reduce(base, action, NOW)).toBe(base);
    }
  });
});

describe("preferences and focus timer", () => {
  it("SET_FOCUS_TIMER_PREFERENCES merges and validates", () => {
    const next = run(createInitialState(), {
      type: "SET_FOCUS_TIMER_PREFERENCES",
      patch: { presetMinutes: 50, selectedSubject: "Math", lastUsedAt: 99 },
    });
    expect(next.focusTimer).toEqual({ presetMinutes: 50, selectedSubject: "Math", lastUsedAt: 99 });
    const base = createInitialState();
    expect(reduce(base, { type: "SET_FOCUS_TIMER_PREFERENCES", patch: { presetMinutes: 0 } }, NOW)).toBe(base);
    expect(reduce(base, { type: "SET_FOCUS_TIMER_PREFERENCES", patch: { presetMinutes: 12.5 } }, NOW)).toBe(base);
  });

  it("SET_PREFERENCES merges and validates", () => {
    const next = run(createInitialState(), { type: "SET_PREFERENCES", patch: { analyticsWindowDays: 7 } });
    expect(next.preferences).toEqual({ hasLoadedSampleData: false, analyticsWindowDays: 7 });
    const base = createInitialState();
    expect(reduce(base, { type: "SET_PREFERENCES", patch: { analyticsWindowDays: 0 } }, NOW)).toBe(base);
    expect(reduce(base, { type: "SET_PREFERENCES", patch: { analyticsWindowDays: 3.5 } }, NOW)).toBe(base);
  });
});

describe("sample data actions", () => {
  const sample = buildSampleSessions(TODAY, NOW);

  it("LOAD_SAMPLE_DATA adds the sample records beside real ones and sets the flag", () => {
    const real = makeSession({ id: "real1" });
    const next = run(stateWith(real), { type: "LOAD_SAMPLE_DATA", sessions: sample });
    expect(next.sessions).toHaveLength(1 + sample.length);
    expect(next.sessions.find((s) => s.id === "real1")).toEqual(real);
    expect(next.preferences.hasLoadedSampleData).toBe(true);
  });

  it("loading twice does not duplicate", () => {
    const once = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions: sample }, NOW);
    const twice = reduce(once, { type: "LOAD_SAMPLE_DATA", sessions: sample }, NOW);
    expect(twice).toBe(once);
    expect(twice.sessions).toHaveLength(sample.length);
  });

  it("REMOVE_SAMPLE_DATA removes only sample_ sessions", () => {
    const real = makeSession({ id: "real1" });
    const loaded = reduce(stateWith(real), { type: "LOAD_SAMPLE_DATA", sessions: sample }, NOW);
    const cleaned = run(loaded, { type: "REMOVE_SAMPLE_DATA" });
    expect(cleaned.sessions).toEqual([real]);
    expect(cleaned.preferences.hasLoadedSampleData).toBe(false);
  });

  it("REMOVE_SAMPLE_DATA is a no-op without sample data", () => {
    const base = stateWith(makeSession());
    expect(reduce(base, { type: "REMOVE_SAMPLE_DATA" }, NOW)).toBe(base);
  });

  it("CLEAR_ALL_DATA returns the clean initial state", () => {
    const loaded = reduce(stateWith(makeSession()), { type: "LOAD_SAMPLE_DATA", sessions: sample }, NOW);
    expect(run(loaded, { type: "CLEAR_ALL_DATA" })).toEqual(createInitialState());
  });
});

describe("helpers", () => {
  it("makeSubjectKey is exported from the store", () => {
    expect(makeSubjectKey("  Data   Structures ")).toBe("data structures");
  });

  it("createSession builds a complete record", () => {
    const s = createSession({ date: TODAY, subject: "Art", topic: "", minutes: 10, confidence: 1 }, "id1", NOW);
    expect(s).toEqual({
      id: "id1",
      date: TODAY,
      subject: "Art",
      subjectKey: "art",
      topic: "",
      minutes: 10,
      selfReportedConfidence: 1,
      createdAt: NOW.getTime(),
      updatedAt: NOW.getTime(),
    });
  });

  it("generateId gives distinct ids that never look like sample ids", () => {
    const ids = new Set(Array.from({ length: 50 }, () => generateId()));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id.startsWith("sample_")).toBe(false);
  });
});

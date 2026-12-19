import { describe, expect, it } from "vitest";
import { STORAGE_KEY, createInitialState, loadState, saveState } from "../lib/storage";
import { reduce } from "../lib/store";
import type { StudyAction } from "../lib/store";
import type { StudySprintState, Syllabus } from "../lib/types";
import { deepFreeze, makeMemoryStorage, makeSession } from "./helpers";

const NOW = new Date(2026, 11, 18, 9, 30, 0);

function withSyllabus(syllabus: Syllabus): StudySprintState {
  return { ...createInitialState(), syllabus };
}

const BASE = withSyllabus({
  maths: [
    { id: "m1", title: "Algebra", progress: 40 },
    { id: "m2", title: "Geometry", progress: 0 },
  ],
  physics: [{ id: "p1", title: "Waves", progress: 10 }],
});

function run(state: StudySprintState, action: StudyAction): StudySprintState {
  return reduce(deepFreeze(structuredClone(state)), action, NOW);
}

describe("syllabus actions", () => {
  it("ADD_CHAPTERS adds one or several chapters under the subject key", () => {
    const next = run(createInitialState(), { type: "ADD_CHAPTERS", subjectKey: "Chemistry", input: "Bonding, Acids" });
    expect(next.syllabus?.chemistry?.map((c) => c.title)).toEqual(["Bonding", "Acids"]);
    expect(next.syllabus?.chemistry?.every((c) => c.progress === 0 && c.id.length > 0)).toBe(true);
  });

  it("ADD_CHAPTERS with nothing to add returns the same state", () => {
    const state = createInitialState();
    expect(reduce(state, { type: "ADD_CHAPTERS", subjectKey: "Maths", input: " , " }, NOW)).toBe(state);
    expect(reduce(BASE, { type: "ADD_CHAPTERS", subjectKey: "maths", input: "algebra" }, NOW)).toBe(BASE);
  });

  it("REMOVE_CHAPTER removes it, and an unknown id changes nothing", () => {
    const next = run(BASE, { type: "REMOVE_CHAPTER", chapterId: "m2" });
    expect(next.syllabus?.maths?.map((c) => c.id)).toEqual(["m1"]);
    expect(reduce(BASE, { type: "REMOVE_CHAPTER", chapterId: "zzz" }, NOW)).toBe(BASE);
    expect(reduce(createInitialState(), { type: "REMOVE_CHAPTER", chapterId: "m1" }, NOW).syllabus).toBeUndefined();
  });

  it("SET_CHAPTER_PROGRESS may lower or raise, and bad input changes nothing", () => {
    expect(run(BASE, { type: "SET_CHAPTER_PROGRESS", chapterId: "m1", progress: 10 }).syllabus?.maths?.[0]?.progress).toBe(10);
    expect(run(BASE, { type: "SET_CHAPTER_PROGRESS", chapterId: "m1", progress: 100 }).syllabus?.maths?.[0]?.progress).toBe(100);
    expect(reduce(BASE, { type: "SET_CHAPTER_PROGRESS", chapterId: "m1", progress: Number.NaN }, NOW)).toBe(BASE);
    expect(reduce(BASE, { type: "SET_CHAPTER_PROGRESS", chapterId: "zzz", progress: 50 }, NOW)).toBe(BASE);
  });

  it("does not touch sessions, the weekly goal or preferences", () => {
    const state: StudySprintState = { ...BASE, sessions: [makeSession({ subject: "Maths", date: "2026-12-18" })] };
    const next = run(state, { type: "SET_CHAPTER_PROGRESS", chapterId: "m1", progress: 90 });
    expect(next.sessions).toEqual(state.sessions);
    expect(next.weeklyGoalMinutes).toBe(state.weeklyGoalMinutes);
    expect(next.preferences).toEqual(state.preferences);
  });
});

describe("saving a session with a chapter", () => {
  const session = (overrides = {}) =>
    makeSession({ subject: "Maths", date: "2026-12-18", chapterId: "m1", ...overrides });

  it("raises the chapter progress and keeps the chapterId", () => {
    const s = session();
    const next = run(BASE, { type: "ADD_SESSION", session: s, chapterProgress: 75 });
    expect(next.syllabus?.maths?.[0]?.progress).toBe(75);
    expect(next.sessions[0]?.chapterId).toBe("m1");
    expect(next.syllabus?.maths?.[1]).toEqual({ id: "m2", title: "Geometry", progress: 0 });
  });

  it("never lowers the chapter progress", () => {
    const next = run(BASE, { type: "ADD_SESSION", session: session(), chapterProgress: 5 });
    expect(next.syllabus?.maths?.[0]?.progress).toBe(40);
    expect(next.sessions[0]?.chapterId).toBe("m1");
  });

  it("keeps progress when no 'chapter progress now' value is given", () => {
    const next = run(BASE, { type: "ADD_SESSION", session: session() });
    expect(next.syllabus).toEqual(BASE.syllabus);
    expect(next.sessions[0]?.chapterId).toBe("m1");
  });

  it("drops a chapterId that does not exist, and changes no progress", () => {
    const next = run(BASE, { type: "ADD_SESSION", session: session({ chapterId: "nope" }), chapterProgress: 90 });
    expect(next.sessions).toHaveLength(1);
    expect("chapterId" in (next.sessions[0] ?? {})).toBe(false);
    expect(next.syllabus).toEqual(BASE.syllabus);
  });

  it("drops a chapterId that belongs to another subject", () => {
    const next = run(BASE, { type: "ADD_SESSION", session: session({ chapterId: "p1" }), chapterProgress: 90 });
    expect("chapterId" in (next.sessions[0] ?? {})).toBe(false);
    expect(next.syllabus?.physics?.[0]?.progress).toBe(10);
  });

  it("accepts the subject typed in any letter case", () => {
    const next = run(BASE, { type: "ADD_SESSION", session: session({ subject: "  MATHS " }), chapterProgress: 60 });
    expect(next.syllabus?.maths?.[0]?.progress).toBe(60);
  });

  it("a session without a chapter leaves the state shape alone (no syllabus key is added)", () => {
    const next = run(createInitialState(), { type: "ADD_SESSION", session: makeSession({ date: "2026-12-18" }), chapterProgress: 50 });
    expect(next.sessions).toHaveLength(1);
    expect("syllabus" in next).toBe(false);
  });

  it("a rejected session (future date) changes nothing", () => {
    const rejected = session({ date: "2026-12-30" });
    expect(reduce(BASE, { type: "ADD_SESSION", session: rejected, chapterProgress: 90 }, NOW)).toBe(BASE);
  });
});

describe("editing, deleting and restoring never recalculate progress", () => {
  const saved = run(BASE, {
    type: "ADD_SESSION",
    session: makeSession({ id: "s1", subject: "Maths", date: "2026-12-18", chapterId: "m1" }),
    chapterProgress: 80,
  });

  it("edit keeps progress and the chapterId", () => {
    const next = run(saved, { type: "UPDATE_SESSION", sessionId: "s1", patch: { minutes: 90, selfReportedConfidence: 2 } });
    expect(next.syllabus).toEqual(saved.syllabus);
    expect(next.sessions[0]?.chapterId).toBe("m1");
    expect(next.sessions[0]?.minutes).toBe(90);
  });

  it("edit that moves the session to another subject drops the chapterId, still no progress change", () => {
    const next = run(saved, { type: "UPDATE_SESSION", sessionId: "s1", patch: { subject: "Physics" } });
    expect("chapterId" in (next.sessions[0] ?? {})).toBe(false);
    expect(next.syllabus).toEqual(saved.syllabus);
  });

  it("edit that only changes the spelling of the subject keeps the chapterId", () => {
    const next = run(saved, { type: "UPDATE_SESSION", sessionId: "s1", patch: { subject: "MATHS" } });
    expect(next.sessions[0]?.chapterId).toBe("m1");
  });

  it("delete keeps progress", () => {
    const next = run(saved, { type: "DELETE_SESSION", sessionId: "s1" });
    expect(next.sessions).toEqual([]);
    expect(next.syllabus?.maths?.[0]?.progress).toBe(80);
  });

  it("restore keeps progress and does not apply a progress value", () => {
    const deleted = run(saved, { type: "DELETE_SESSION", sessionId: "s1" });
    const restored = run(deleted, { type: "RESTORE_SESSION", session: saved.sessions[0]! });
    expect(restored.sessions).toHaveLength(1);
    expect(restored.syllabus?.maths?.[0]?.progress).toBe(80);
  });

  it("removing a chapter keeps the sessions that point at it", () => {
    const next = run(saved, { type: "REMOVE_CHAPTER", chapterId: "m1" });
    expect(next.sessions[0]?.chapterId).toBe("m1");
  });
});

describe("saved data", () => {
  // Exactly what the version before chapters wrote: no syllabus, no chapterId.
  const OLD_SAVED = {
    schemaVersion: 1,
    weeklyGoalMinutes: 600,
    sessions: [
      {
        id: "a1",
        date: "2026-12-17",
        subject: "Mathematics",
        subjectKey: "mathematics",
        topic: "Functions",
        minutes: 45,
        selfReportedConfidence: 3,
        verifiedConfidence: 4,
        auditNote: "Explained it well",
        auditAt: 1_800_000_000_000,
        createdAt: 1_800_000_000_000,
        updatedAt: 1_800_000_000_100,
      },
      {
        id: "a2",
        date: "2026-12-18",
        subject: "Physics",
        subjectKey: "physics",
        topic: "",
        minutes: 30,
        selfReportedConfidence: 2,
        createdAt: 1_800_000_100_000,
        updatedAt: 1_800_000_100_000,
      },
    ],
    examProfile: {
      enabled: true,
      examName: "Finals",
      examDate: "2027-02-01",
      targetOutcome: "90 percent",
      intensity: "moderate",
      dailyAvailableMinutes: 120,
      weaknessNotes: [],
    },
    activePlan: null,
    planHistory: [],
    focusTimer: { presetMinutes: 25, selectedSubject: "Physics" },
    preferences: { hasLoadedSampleData: false, analyticsWindowDays: 30 },
  };

  it("loads a state saved before chapters existed, unchanged, with no syllabus added", () => {
    const storage = makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(OLD_SAVED) });
    const result = loadState(storage, NOW);
    expect(result.source).toBe("loaded");
    expect(result.state).toEqual(OLD_SAVED);
    expect("syllabus" in result.state).toBe(false);
    expect(result.state.sessions.some((session) => "chapterId" in session)).toBe(false);
  });

  it("saves that state back byte for byte", () => {
    const storage = makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(OLD_SAVED) });
    const { state } = loadState(storage, NOW);
    saveState(state, storage);
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? "null")).toEqual(OLD_SAVED);
  });

  it("round-trips chapters and a session's chapterId", () => {
    const storage = makeMemoryStorage();
    const state = run(BASE, {
      type: "ADD_SESSION",
      session: makeSession({ id: "s9", subject: "Maths", date: "2026-12-18", chapterId: "m2" }),
      chapterProgress: 30,
    });
    expect(saveState(state, storage)).toEqual({ ok: true });
    const loaded = loadState(storage, NOW);
    expect(loaded.source).toBe("loaded");
    expect(loaded.state).toEqual(state);
    expect(loaded.state.syllabus?.maths?.[1]?.progress).toBe(30);
  });

  it("treats a damaged syllabus as damaged data and starts fresh with a recovery copy", () => {
    const bad = { ...OLD_SAVED, syllabus: { maths: [{ id: "x", title: "A", progress: 140 }] } };
    const storage = makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(bad) });
    expect(loadState(storage, NOW).source).toBe("recovered");

    const duplicateIds = {
      ...OLD_SAVED,
      syllabus: { maths: [{ id: "x", title: "A", progress: 0 }], physics: [{ id: "x", title: "B", progress: 0 }] },
    };
    expect(loadState(makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(duplicateIds) }), NOW).source).toBe("recovered");

    const wrongKey = { ...OLD_SAVED, syllabus: { Maths: [{ id: "x", title: "A", progress: 0 }] } };
    expect(loadState(makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(wrongKey) }), NOW).source).toBe("recovered");
  });

  it("CLEAR_ALL_DATA removes chapters too", () => {
    expect(reduce(BASE, { type: "CLEAR_ALL_DATA" }, NOW).syllabus).toBeUndefined();
  });
});

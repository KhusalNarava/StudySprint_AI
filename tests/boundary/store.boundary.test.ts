import { describe, expect, it } from "vitest";
import { createInitialState } from "@/lib/storage";
import { sortHistory, weeklyLoggedMinutes, weeklyProgress } from "@/lib/selectors";
import { createSession, reduce, type StudyAction } from "@/lib/store";
import { validateStudyEntry } from "@/lib/schemas";
import { asConfidence, deepFreeze, NOW, session, TODAY } from "./support";
import type { StudySession, StudySprintState } from "@/lib/types";

function saved(minutes: number, date = TODAY, subject = "Math"): StudySession {
  const parsed = validateStudyEntry(
    { date, subject, topic: "Drill", minutes, confidence: 3 },
    TODAY,
  );
  if (!parsed.ok) throw new Error("fixture entry should be valid");
  return createSession(parsed.data, `id-${date}-${subject}-${minutes}`, NOW);
}

function withSessions(list: StudySession[], goal = 600): StudySprintState {
  return { ...createInitialState(), weeklyGoalMinutes: goal, sessions: list };
}

describe("rejected actions", () => {
  it("returns the same state object and does not change a frozen record", () => {
    const original = saved(40);
    const state = deepFreeze(withSessions([original, saved(20, "2026-12-17", "Physics")]));
    const future = session({
      id: "future",
      date: "2026-12-19",
      subject: "Math",
      minutes: 30,
      selfReportedConfidence: 3,
      createdAt: 5,
    });
    const rejected: StudyAction[] = [
      { type: "ADD_SESSION", session: future },
      { type: "ADD_SESSION", session: { ...original, minutes: 0 } },
      { type: "ADD_SESSION", session: original },
      { type: "UPDATE_SESSION", sessionId: original.id, patch: { minutes: -1 } },
      { type: "UPDATE_SESSION", sessionId: original.id, patch: { date: "2026-02-30" } },
      { type: "UPDATE_SESSION", sessionId: "missing", patch: { minutes: 10 } },
      { type: "DELETE_SESSION", sessionId: "missing" },
      { type: "SET_WEEKLY_GOAL", minutes: 0 },
      { type: "SET_WEEKLY_GOAL", minutes: -5 },
      { type: "SET_WEEKLY_GOAL", minutes: 10081 },
      { type: "SET_WEEKLY_GOAL", minutes: 1.5 },
      { type: "RESTORE_SESSION", session: future },
    ];
    for (const action of rejected) {
      expect(reduce(state, action, NOW), action.type).toBe(state);
    }
    expect(state.sessions[0]?.minutes).toBe(40);
    expect(state.weeklyGoalMinutes).toBe(600);
  });
});

describe("edits, deletes, and undo", () => {
  it("recalculates the weekly total after an edit and a delete", () => {
    const today = saved(30);
    const edge = session({
      id: "edge",
      date: "2026-12-12",
      subject: "Math",
      minutes: 40,
      selfReportedConfidence: asConfidence(3),
      createdAt: 2,
    });
    const outside = session({
      id: "outside",
      date: "2026-12-11",
      subject: "Math",
      minutes: 80,
      selfReportedConfidence: asConfidence(3),
      createdAt: 3,
    });
    const state = withSessions([today, edge, outside]);
    expect(weeklyLoggedMinutes(state.sessions, TODAY)).toBe(70);

    const edited = reduce(state, { type: "UPDATE_SESSION", sessionId: today.id, patch: { minutes: 50 } }, NOW);
    expect(edited).not.toBe(state);
    expect(edited.sessions.find((item) => item.id === today.id)?.minutes).toBe(50);
    expect(state.sessions.find((item) => item.id === today.id)?.minutes).toBe(30);
    expect(weeklyLoggedMinutes(edited.sessions, TODAY)).toBe(90);

    const removed = reduce(edited, { type: "DELETE_SESSION", sessionId: edge.id }, NOW);
    expect(removed.sessions.map((item) => item.id)).not.toContain(edge.id);
    expect(weeklyLoggedMinutes(removed.sessions, TODAY)).toBe(50);
  });

  it("restores a deleted session with the same id and the same sort position", () => {
    const newest = session({
      id: "newest",
      date: TODAY,
      subject: "Math",
      minutes: 20,
      selfReportedConfidence: 4,
      createdAt: 30,
    });
    const middle = session({
      id: "middle",
      date: "2026-12-15",
      subject: "Physics",
      minutes: 25,
      selfReportedConfidence: 2,
      createdAt: 20,
    });
    const oldest = session({
      id: "oldest",
      date: "2026-12-12",
      subject: "Chemistry",
      minutes: 15,
      selfReportedConfidence: 3,
      createdAt: 10,
    });
    const state = withSessions([oldest, newest, middle]);
    const before = sortHistory(state.sessions).map((item) => item.id);
    expect(before).toEqual(["newest", "middle", "oldest"]);

    const deleted = reduce(state, { type: "DELETE_SESSION", sessionId: "middle" }, NOW);
    expect(sortHistory(deleted.sessions).map((item) => item.id)).toEqual(["newest", "oldest"]);

    const restored = reduce(deleted, { type: "RESTORE_SESSION", session: middle }, NOW);
    const again = restored.sessions.find((item) => item.id === "middle");
    expect(again?.id).toBe("middle");
    expect(again?.date).toBe("2026-12-15");
    expect(again?.minutes).toBe(25);
    expect(sortHistory(restored.sessions).map((item) => item.id)).toEqual(before);
  });

  it("changes goal progress from the stored minute goal", () => {
    const state = withSessions([saved(300)]);
    expect(weeklyProgress(state, TODAY)).toMatchObject({ percent: 50, remainingMinutes: 300 });
    const tighter = reduce(state, { type: "SET_WEEKLY_GOAL", minutes: 300 }, NOW);
    expect(weeklyProgress(tighter, TODAY)).toMatchObject({
      goalMinutes: 300,
      loggedMinutes: 300,
      percent: 100,
      remainingMinutes: 0,
    });
    const wider = reduce(state, { type: "SET_WEEKLY_GOAL", minutes: 1200 }, NOW);
    expect(weeklyProgress(wider, TODAY)).toMatchObject({ percent: 25, remainingMinutes: 900 });
    expect(reduce(state, { type: "SET_WEEKLY_GOAL", minutes: 1 }, NOW).weeklyGoalMinutes).toBe(1);
    expect(reduce(state, { type: "SET_WEEKLY_GOAL", minutes: 10080 }, NOW).weeklyGoalMinutes).toBe(10080);
  });

  it("applies a verified score without erasing the self rating", () => {
    const logged = saved(45);
    const state = withSessions([logged]);
    const next = reduce(
      state,
      {
        type: "APPLY_FEYNMAN_CALIBRATION",
        sessionId: logged.id,
        confidence: 2,
        note: "Short audit note",
        auditAt: 1_700_000_000_000,
      },
      NOW,
    );
    const updated = next.sessions[0];
    expect(updated?.selfReportedConfidence).toBe(3);
    expect(updated?.verifiedConfidence).toBe(2);
    expect(state.sessions[0]?.verifiedConfidence).toBeUndefined();
  });

  it("clears to an empty state", () => {
    const state = withSessions([saved(45)], 900);
    const cleared = reduce(state, { type: "CLEAR_ALL_DATA" }, NOW);
    expect(cleared.sessions).toEqual([]);
    expect(cleared.weeklyGoalMinutes).toBe(600);
    expect(cleared.preferences.hasLoadedSampleData).toBe(false);
    expect(cleared.examProfile.enabled).toBe(false);
  });
});

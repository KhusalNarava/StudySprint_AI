import { describe, expect, it } from "vitest";
import { DIGEST_MAX_SUBJECTS, buildContextDigest } from "../lib/context-digest";
import { createInitialState } from "../lib/storage";
import type { StudySprintState, Syllabus } from "../lib/types";
import { deepFreeze, makeSession } from "./helpers";

const TODAY = "2026-12-18";
const NOW = new Date(2026, 11, 18, 12, 0, 0);

function withState(over: Partial<StudySprintState>): StudySprintState {
  return { ...createInitialState(), ...over };
}

describe("buildContextDigest: chapters", () => {
  const syllabus: Syllabus = {
    maths: [
      { id: "a", title: "A", progress: 100 },
      { id: "b", title: "B", progress: 100 },
      { id: "c", title: "C", progress: 50 },
    ],
    physics: [{ id: "d", title: "D", progress: 0 }],
    "data science": [{ id: "e", title: "E", progress: 100 }],
  };

  it("is left out when there are no chapters, so the old digest shape is unchanged", () => {
    const digest = buildContextDigest(createInitialState(), TODAY, NOW);
    expect(digest.syllabus).toBeUndefined();
    expect("syllabus" in digest).toBe(false);
    const empty = buildContextDigest(withState({ syllabus: {} }), TODAY, NOW);
    expect("syllabus" in empty).toBe(false);
  });

  it("lists completed and remaining chapters and the percent, least done first", () => {
    const state = withState({ syllabus, sessions: [makeSession({ subject: "MATHS", date: TODAY })] });
    const digest = buildContextDigest(deepFreeze(state), TODAY, NOW);
    expect(digest.syllabus).toEqual([
      { subject: "Physics", completedChapters: 0, remainingChapters: 1, syllabusPercent: 0 },
      { subject: "Maths", completedChapters: 2, remainingChapters: 1, syllabusPercent: 83 },
      { subject: "Data Science", completedChapters: 1, remainingChapters: 0, syllabusPercent: 100 },
    ]);
  });

  it("names a subject with no sessions in Title Case from its key", () => {
    const digest = buildContextDigest(withState({ syllabus }), TODAY, NOW);
    expect(digest.syllabus?.map((item) => item.subject)).toEqual(["Physics", "Maths", "Data Science"]);
  });

  it("is capped at the subject limit", () => {
    const many: Syllabus = {};
    for (let i = 0; i < DIGEST_MAX_SUBJECTS + 5; i += 1) many[`subject ${i}`] = [{ id: `c${i}`, title: "T", progress: i }];
    const digest = buildContextDigest(withState({ syllabus: many }), TODAY, NOW);
    expect(digest.syllabus).toHaveLength(DIGEST_MAX_SUBJECTS);
    expect(digest.syllabus?.[0]?.syllabusPercent).toBe(0);
  });
});

describe("buildContextDigest: today and streak", () => {
  it("is left out when there are no sessions, so the old digest shape is unchanged", () => {
    expect("studyToday" in buildContextDigest(createInitialState(), TODAY, NOW)).toBe(false);
  });

  it("reports today's subject count, the goal and the streak", () => {
    const state = withState({
      sessions: [
        makeSession({ subject: "Maths", date: TODAY }),
        makeSession({ subject: "Physics", date: TODAY }),
        makeSession({ subject: "Maths", date: "2026-12-17" }),
        makeSession({ subject: "Maths", date: "2026-12-15" }),
      ],
    });
    expect(buildContextDigest(state, TODAY, NOW).studyToday).toEqual({
      subjectsStudied: 2,
      dailyGoal: 1,
      goalMet: true,
      currentStreak: 2,
    });
    expect(buildContextDigest(state, TODAY, NOW, { dailyGoal: 3 }).studyToday).toEqual({
      subjectsStudied: 2,
      dailyGoal: 3,
      goalMet: false,
      currentStreak: 0,
    });
  });

  it("treats a bad daily goal as 1 and counts only today's own sessions", () => {
    const state = withState({ sessions: [makeSession({ subject: "Maths", date: "2026-12-10" })] });
    expect(buildContextDigest(state, TODAY, NOW, { dailyGoal: 99 }).studyToday).toEqual({
      subjectsStudied: 0,
      dailyGoal: 1,
      goalMet: false,
      currentStreak: 0,
    });
  });
});

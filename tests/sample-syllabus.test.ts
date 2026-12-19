import { describe, expect, it } from "vitest";
import { shouldCelebrate } from "../lib/celebrate";
import { subjectsStudiedToday } from "../lib/consistency";
import { daysBetweenLocalDates } from "../lib/date";
import { buildSampleSessions, buildSampleSyllabus } from "../lib/sample-data";
import { SyllabusSchema } from "../lib/schemas";
import { groupBySubject } from "../lib/selectors";
import { createInitialState } from "../lib/storage";
import { reduce } from "../lib/store";
import { chapterDone, overallSyllabusPercent } from "../lib/syllabus";
import type { StudySprintState } from "../lib/types";

const NOW = new Date(2026, 11, 18, 9, 30, 0);
const TODAY = "2026-12-18";

describe("sample data for the redesign", () => {
  const sessions = buildSampleSessions(TODAY, NOW);
  const syllabus = buildSampleSyllabus();

  it("has four or more subjects, each with two or more sessions inside the last 30 days", () => {
    const groups = groupBySubject(sessions);
    expect(groups.length).toBeGreaterThanOrEqual(4);
    for (const group of groups) {
      const recent = group.sessions.filter((s) => {
        const age = daysBetweenLocalDates(s.date, TODAY);
        return age >= 0 && age <= 29;
      });
      expect(recent.length, group.subject).toBeGreaterThanOrEqual(2);
    }
  });

  it("has three or four chapters for every sample subject, with mixed progress", () => {
    const subjectKeys = groupBySubject(sessions).map((g) => g.subjectKey);
    for (const key of subjectKeys) {
      const chapters = syllabus[key] ?? [];
      expect(chapters.length, key).toBeGreaterThanOrEqual(3);
      expect(chapters.length, key).toBeLessThanOrEqual(4);
      expect(chapters.some(chapterDone), key).toBe(true);
      expect(chapters.some((c) => c.progress < 100), key).toBe(true);
    }
    const all = Object.values(syllabus).flat();
    expect(all.some((c) => c.progress === 0)).toBe(true);
    expect(all.some((c) => c.progress > 0 && c.progress < 100)).toBe(true);
    expect(overallSyllabusPercent(syllabus)).toBeGreaterThan(0);
    expect(overallSyllabusPercent(syllabus)).toBeLessThan(100);
  });

  it("is valid, uses sample_ ids that are unique, and has plain fictional titles", () => {
    expect(SyllabusSchema.safeParse(syllabus).success).toBe(true);
    const ids = Object.values(syllabus).flat().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("sample_"))).toBe(true);
    const text = Object.values(syllabus).flat().map((c) => c.title).join(" ");
    expect(text).not.toMatch(/[@\d]|https?:|www\./i);
  });

  it("is deterministic", () => {
    expect(buildSampleSyllabus()).toEqual(syllabus);
  });
});

describe("loading and removing sample data with chapters", () => {
  const sessions = buildSampleSessions(TODAY, NOW);
  const syllabus = buildSampleSyllabus();

  it("loads sessions and chapters together", () => {
    const state = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW);
    expect(state.sessions).toHaveLength(sessions.length);
    expect(state.syllabus).toEqual(syllabus);
    expect(state.preferences.hasLoadedSampleData).toBe(true);
  });

  it("loads sessions alone as before (no syllabus key added)", () => {
    const state = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions }, NOW);
    expect("syllabus" in state).toBe(false);
  });

  it("keeps the student's own chapters, next to the sample ones, and removes only the sample ones", () => {
    const own: StudySprintState = {
      ...createInitialState(),
      syllabus: { mathematics: [{ id: "mine", title: "My chapter", progress: 10 }], art: [{ id: "art1", title: "Colour", progress: 0 }] },
    };
    const loaded = reduce(own, { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW);
    expect(loaded.syllabus?.mathematics?.map((c) => c.id)).toEqual(["mine", "sample_ch_001", "sample_ch_002", "sample_ch_003", "sample_ch_004"]);
    expect(loaded.syllabus?.art).toEqual(own.syllabus?.art);

    const removed = reduce(loaded, { type: "REMOVE_SAMPLE_DATA" }, NOW);
    expect(removed.sessions).toEqual([]);
    expect(removed.syllabus).toEqual(own.syllabus);
    expect(removed.preferences.hasLoadedSampleData).toBe(false);
  });

  it("removing leaves a state with no syllabus key when the student had none", () => {
    const loaded = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW);
    const removed = reduce(loaded, { type: "REMOVE_SAMPLE_DATA" }, NOW);
    expect(removed).toEqual(createInitialState());
    expect("syllabus" in removed).toBe(false);
  });

  it("loading twice does not repeat chapters", () => {
    const once = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW);
    expect(reduce(once, { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW)).toBe(once);
  });

  it("ignores a hostile sample syllabus without losing the sessions", () => {
    const bad = { mathematics: [{ id: "x", title: "T", progress: 500 }] };
    const state = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions, syllabus: bad }, NOW);
    expect(state.sessions).toHaveLength(sessions.length);
    expect("syllabus" in state).toBe(false);
  });

  it("never celebrates: the sample source is refused even when it crosses both goals", () => {
    const loaded = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions, syllabus }, NOW);
    const result = shouldCelebrate(
      { subjectsToday: 0, weekMinutes: 0 },
      { subjectsToday: subjectsStudiedToday(loaded.sessions, TODAY), weekMinutes: 9999 },
      { dailySubjects: 1, weeklyMinutes: 600 },
      { days: [], weeks: [] },
      "sample",
      { today: TODAY, sessionDate: TODAY },
    );
    expect(subjectsStudiedToday(loaded.sessions, TODAY)).toBeGreaterThan(0);
    expect(result).toEqual({ daily: false, weekly: false });
  });
});

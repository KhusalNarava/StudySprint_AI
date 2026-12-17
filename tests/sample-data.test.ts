import { describe, expect, it } from "vitest";
import { daysBetweenLocalDates, isSupportedDate } from "../lib/date";
import { buildSampleSessions } from "../lib/sample-data";
import { StudySessionSchema } from "../lib/schemas";
import { groupBySubject, inactiveSubjects, minutesBySubject, weakestSubject } from "../lib/selectors";
import { reduce } from "../lib/store";
import { createInitialState } from "../lib/storage";

const NOW = new Date(2026, 11, 18, 9, 30, 0);
const TODAY = "2026-12-18";

describe("buildSampleSessions", () => {
  const sessions = buildSampleSessions(TODAY, NOW);

  it("returns valid records with unique sample_ ids", () => {
    expect(sessions.length).toBeGreaterThanOrEqual(12);
    expect(new Set(sessions.map((s) => s.id)).size).toBe(sessions.length);
    for (const session of sessions) {
      expect(session.id.startsWith("sample_")).toBe(true);
      expect(StudySessionSchema.safeParse(session).success).toBe(true);
      expect(isSupportedDate(session.date)).toBe(true);
      expect(session.date <= TODAY).toBe(true);
    }
  });

  it("has at least four subjects and at least one with six or more sessions", () => {
    const groups = groupBySubject(sessions);
    expect(groups.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...groups.map((g) => g.sessions.length))).toBeGreaterThanOrEqual(6);
  });

  it("varies duration and confidence and gives some entries topics", () => {
    expect(new Set(sessions.map((s) => s.minutes)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(sessions.map((s) => s.selfReportedConfidence)).size).toBeGreaterThanOrEqual(4);
    expect(sessions.some((s) => s.topic !== "")).toBe(true);
    expect(sessions.some((s) => s.topic === "")).toBe(true);
  });

  it("spreads at least 12 sessions across the last 30 days", () => {
    const ages = sessions.map((s) => daysBetweenLocalDates(s.date, TODAY));
    expect(ages.filter((age) => age >= 0 && age <= 29).length).toBeGreaterThanOrEqual(12);
    expect(Math.max(...ages)).toBeGreaterThanOrEqual(20);
  });

  it("shows the window edge: one entry exactly 6 days ago and one exactly 7 days ago", () => {
    const ages = sessions.map((s) => daysBetweenLocalDates(s.date, TODAY));
    expect(ages).toContain(6);
    expect(ages).toContain(7);
  });

  it("triggers the inactivity alert for at least one subject (4 or more days)", () => {
    const inactive = inactiveSubjects(sessions, TODAY);
    expect(inactive.length).toBeGreaterThanOrEqual(1);
    expect(inactive[0].daysInactive).toBeGreaterThanOrEqual(4);
  });

  it("has a low-confidence subject (average 2.5 or lower) as the weakest this week", () => {
    const weakest = weakestSubject(sessions, TODAY);
    expect(weakest).not.toBeNull();
    expect(weakest!.averageConfidence).toBeLessThanOrEqual(2.5);
    expect(weakest!.lowestRating).toBeLessThanOrEqual(weakest!.averageConfidence);
  });

  it("populates the dashboard window with several subjects", () => {
    expect(minutesBySubject(sessions, TODAY).length).toBeGreaterThanOrEqual(3);
  });

  it("is relative to today: the same shape holds for another day", () => {
    const later = buildSampleSessions("2027-03-02", new Date(2027, 2, 2, 8));
    const ages = later.map((s) => daysBetweenLocalDates(s.date, "2027-03-02"));
    expect(ages).toEqual(sessions.map((s) => daysBetweenLocalDates(s.date, TODAY)));
    expect(inactiveSubjects(later, "2027-03-02")[0].daysInactive).toBeGreaterThanOrEqual(4);
  });

  it("is deterministic for the same inputs", () => {
    expect(buildSampleSessions(TODAY, NOW)).toEqual(sessions);
  });

  it("contains nothing that looks personal in any text field", () => {
    const text = sessions.map((s) => `${s.subject} ${s.topic}`).join(" ");
    expect(text).not.toMatch(/[@\d]|https?:|www\./i);
  });

  it("loads through the reducer unchanged", () => {
    const state = reduce(createInitialState(), { type: "LOAD_SAMPLE_DATA", sessions }, NOW);
    expect(state.sessions).toHaveLength(sessions.length);
    expect(state.preferences.hasLoadedSampleData).toBe(true);
    expect(reduce(state, { type: "REMOVE_SAMPLE_DATA" }, NOW).sessions).toEqual([]);
  });
});

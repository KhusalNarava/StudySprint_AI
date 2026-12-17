import { describe, expect, it } from "vitest";
import { buildContextDigest, DIGEST_MAX_PLAN_SUMMARY_LENGTH, DIGEST_MAX_SUBJECTS, DIGEST_MAX_TEXT_LENGTH, DIGEST_MAX_TOPICS_PER_SUBJECT, DIGEST_MAX_WEAKNESSES } from "@/lib/context-digest";
import { buildSampleSessions } from "@/lib/sample-data";
import { createInitialState } from "@/lib/storage";
import { inactiveSubjects, weeklyLoggedMinutes } from "@/lib/selectors";
import { asConfidence, NOW, oracleShift, oracleWeakest, session, TODAY } from "./support";
import type { Confidence, StudySprintState } from "@/lib/types";

const PERSONAL = /@|https?:\/\/|\+\d{8,}|\d{3}[\s-]\d{3}[\s-]\d{4}/;

function textOf(value: unknown): string {
  return JSON.stringify(value);
}

describe("sample data", () => {
  const first = buildSampleSessions(TODAY, NOW);
  const second = buildSampleSessions(TODAY, NOW);

  it("is deterministic and every id starts with sample_", () => {
    expect(second).toEqual(first);
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first.map((item) => item.id)).size).toBe(first.length);
    expect(first.every((item) => item.id.startsWith("sample_"))).toBe(true);
  });

  it("has four subjects, a low score, and no personal data", () => {
    expect(new Set(first.map((item) => item.subjectKey)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(first.map((item) => item.minutes)).size).toBeGreaterThan(1);
    expect(first.some((item) => item.topic.trim().length > 0)).toBe(true);
    expect(first.some((item) => item.selfReportedConfidence <= 2)).toBe(true);
    for (const item of first) {
      expect(item.minutes).toBeGreaterThanOrEqual(1);
      expect(item.minutes).toBeLessThanOrEqual(1440);
      expect(Number.isInteger(item.minutes)).toBe(true);
      expect(item.selfReportedConfidence).toBeGreaterThanOrEqual(1);
      expect(item.selfReportedConfidence).toBeLessThanOrEqual(5);
      expect(PERSONAL.test(`${item.subject} ${item.topic} ${item.id}`)).toBe(false);
      expect(item.subject).not.toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    }
  });

  it("shifts dates when today moves, and hits the 6-day and 7-day edges", () => {
    expect(first.some((item) => item.date === "2026-12-12")).toBe(true);
    expect(first.some((item) => item.date === "2026-12-11")).toBe(true);
    const inside = first
      .filter((item) => item.date >= "2026-12-12" && item.date <= TODAY)
      .reduce((sum, item) => sum + item.minutes, 0);
    const all = first.reduce((sum, item) => sum + item.minutes, 0);
    expect(weeklyLoggedMinutes(first, TODAY)).toBe(inside);
    expect(inside).toBeLessThan(all);

    const laterToday = "2026-12-25";
    const later = buildSampleSessions(laterToday, NOW);
    expect(later.map((item) => item.date)).toEqual(first.map((item) => oracleShift(item.date, 7)));
  });

  it("includes a subject last studied four or more days ago", () => {
    const latest = new Map<string, string>();
    for (const item of first) {
      const current = latest.get(item.subjectKey);
      if (current === undefined || item.date > current) latest.set(item.subjectKey, item.date);
    }
    expect([...latest.values()].some((date) => date <= "2026-12-14")).toBe(true);
    expect(inactiveSubjects(first, TODAY).length).toBeGreaterThan(0);
  });
});

describe("context digest", () => {
  it("works for an empty state with no exam profile", () => {
    const digest = buildContextDigest(createInitialState(), TODAY, NOW);
    expect(digest.today).toBe(TODAY);
    expect(digest.weeklyGoalMinutes).toBe(600);
    expect(digest.weeklyLoggedMinutes).toBe(0);
    expect(digest.remainingGoalMinutes).toBe(600);
    expect(digest.subjectBreakdown).toEqual([]);
    expect(digest.weakestSubject).toBeUndefined();
    expect(digest.examProfile).toBeUndefined();
    expect(digest.generatedAt).toBe(NOW.getTime());
    expect(textOf(digest)).not.toMatch(PERSONAL);
  });

  it("matches the hand window, hides ids, and stays stable", () => {
    const sessions = [
      session({
        id: "id-SHOULD-NOT-LEAK-math",
        date: TODAY,
        subject: "Math",
        topic: "Algebra",
        minutes: 40,
        selfReportedConfidence: 4,
        createdAt: 2,
      }),
      session({
        id: "id-SHOULD-NOT-LEAK-old",
        date: "2026-12-11",
        subject: "Math",
        topic: "Old topic",
        minutes: 100,
        selfReportedConfidence: 1,
        createdAt: 1,
      }),
      session({
        id: "id-SHOULD-NOT-LEAK-physics",
        date: "2026-12-17",
        subject: "Physics",
        topic: "Waves",
        minutes: 20,
        selfReportedConfidence: 5,
        verifiedConfidence: 1,
        createdAt: 3,
      }),
      session({
        id: "id-SHOULD-NOT-LEAK-history",
        date: "2026-12-01",
        subject: "History",
        topic: "Wars",
        minutes: 35,
        selfReportedConfidence: 2,
        createdAt: 4,
      }),
    ];
    const state: StudySprintState = {
      ...createInitialState(),
      sessions,
      examProfile: {
        enabled: true,
        examName: "Board exam",
        examDate: "2026-12-28",
        targetOutcome: "90 percentile",
        intensity: "steady",
        dailyAvailableMinutes: 90,
        weaknessNotes: [
          {
            id: "note-SHOULD-NOT-LEAK",
            subject: "Physics",
            topic: "Waves",
            note: "Needs another pass",
            source: "student",
            createdAt: 5,
          },
          {
            id: "note-resolved",
            subject: "Math",
            topic: "Old",
            note: "Resolved unique phrase",
            source: "student",
            createdAt: 4,
            resolvedAt: 6,
          },
        ],
      },
    };
    const digest = buildContextDigest(state, TODAY, NOW);
    const again = buildContextDigest(state, TODAY, NOW);
    expect(again).toEqual(digest);
    expect(digest.weeklyLoggedMinutes).toBe(60);
    expect(digest.remainingGoalMinutes).toBe(540);
    expect(textOf(digest)).not.toContain("SHOULD-NOT-LEAK");
    expect(textOf(digest)).not.toContain("Resolved unique phrase");
    expect(digest.examProfile).toMatchObject({
      examName: "Board exam",
      examDate: "2026-12-28",
      daysRemaining: 10,
      intensity: "steady",
    });
    const physics = digest.subjectBreakdown.find((item) => item.subject.toLowerCase() === "physics");
    expect(physics?.minutes).toBe(20);
    expect(physics?.averageConfidence).toBe(1);
    expect(physics?.daysInactive).toBe(1);
    expect(physics?.lastStudiedDate).toBe("2026-12-17");
    const math = digest.subjectBreakdown.find((item) => item.subject.toLowerCase() === "math");
    expect(math?.minutes).toBe(40);
    expect(math?.averageConfidence).toBe(4);
    expect(math?.lastStudiedDate).toBe(TODAY);
    expect(math?.daysInactive).toBe(0);
    const history = digest.subjectBreakdown.find((item) => item.subject.toLowerCase() === "history");
    expect(history).toBeDefined();
    expect(history?.minutes).toBe(0);
    expect(history?.daysInactive).toBe(17);
    expect(history?.lastStudiedDate).toBe("2026-12-01");
    const oracle = oracleWeakest(
      [
        { id: "m", date: TODAY, subjectKey: "math", minutes: 40, confidence: asConfidence(4), createdAt: 2 },
        { id: "p", date: "2026-12-17", subjectKey: "physics", minutes: 20, confidence: asConfidence(5), verified: 1 as Confidence, createdAt: 3 },
      ],
      TODAY,
    );
    expect(digest.weakestSubject?.subject.toLowerCase()).toBe(oracle?.key);
    expect(digest.weakestSubject?.averageConfidence).toBeCloseTo(oracle?.average ?? -1, 6);
    const keys = new Set<string>();
    const walk = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          keys.add(key);
          walk(child);
        }
      }
    };
    walk(digest);
    expect(keys.has("id")).toBe(false);
  });

  it("caps subjects, topics, weaknesses, and long text", () => {
    const sessions = [];
    for (let subjectIndex = 0; subjectIndex < 20; subjectIndex += 1) {
      for (let topicIndex = 0; topicIndex < 8; topicIndex += 1) {
        sessions.push(
          session({
            id: `bulk-${subjectIndex}-${topicIndex}`,
            date: TODAY,
            subject: `Subject ${String(subjectIndex).padStart(2, "0")}`,
            topic: `Topic ${topicIndex}`,
            minutes: 10,
            selfReportedConfidence: ((subjectIndex + topicIndex) % 5) + 1 as Confidence,
            createdAt: subjectIndex * 10 + topicIndex,
          }),
        );
      }
    }
    const longNote = "N".repeat(400);
    const state: StudySprintState = {
      ...createInitialState(),
      sessions,
      activePlan: {
        id: "plan-hidden",
        mode: "standard",
        generatedAt: 1,
        planningStartDate: TODAY,
        planningEndDate: "2026-12-20",
        summary: "S".repeat(500),
        items: [],
        basedOnSessionIds: ["bulk-0-0"],
      },
      examProfile: {
        enabled: true,
        examName: "E".repeat(80),
        examDate: null,
        targetOutcome: "",
        intensity: "moderate",
        dailyAvailableMinutes: 60,
        weaknessNotes: [
          ...Array.from({ length: 12 }, (_, index) => ({
            id: `note-${index}`,
            subject: "Subject 00",
            topic: `Weak ${index}`,
            note: index === 0 ? longNote : `Different note ${index}`,
            source: "student" as const,
            createdAt: 100 + index,
          })),
          {
            id: "dup-a",
            subject: "Subject 00",
            topic: "Same",
            note: "Duplicate weakness text",
            source: "student" as const,
            createdAt: 200,
          },
          {
            id: "dup-b",
            subject: "Subject 00",
            topic: "Same",
            note: "Duplicate weakness text",
            source: "student" as const,
            createdAt: 201,
          },
        ],
      },
    };
    const digest = buildContextDigest(state, TODAY, NOW);
    expect(digest.subjectBreakdown.length).toBeLessThanOrEqual(DIGEST_MAX_SUBJECTS);
    expect(digest.subjectBreakdown.length).toBeLessThan(20);
    expect(DIGEST_MAX_SUBJECTS).toBeLessThanOrEqual(20);
    for (const subject of digest.subjectBreakdown) {
      expect(subject.topics.length).toBeLessThanOrEqual(DIGEST_MAX_TOPICS_PER_SUBJECT);
      expect(subject.subject.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      for (const topic of subject.topics) {
        expect(topic.topic.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      }
    }
    expect(digest.activeWeaknesses.length).toBeLessThanOrEqual(DIGEST_MAX_WEAKNESSES);
    expect(digest.activeWeaknesses.length).toBeLessThan(14);
    expect(digest.activeWeaknesses.filter((item) => item.note.includes("Duplicate weakness")).length).toBe(1);
    for (const note of digest.activeWeaknesses) {
      expect(note.note.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
      expect(note.subject.length).toBeLessThanOrEqual(DIGEST_MAX_TEXT_LENGTH);
    }
    expect(textOf(digest).includes("N".repeat(DIGEST_MAX_TEXT_LENGTH + 1))).toBe(false);
    expect(textOf(digest).includes("S".repeat(DIGEST_MAX_PLAN_SUMMARY_LENGTH + 1))).toBe(false);
    if (digest.currentPlanSummary) {
      expect(digest.currentPlanSummary.length).toBeLessThanOrEqual(DIGEST_MAX_PLAN_SUMMARY_LENGTH);
    }
    expect(textOf(digest)).not.toContain("plan-hidden");
    expect(textOf(digest)).not.toContain("bulk-0-0");
    const names = digest.subjectBreakdown.map((item) => item.subject).join("|");
    expect(buildContextDigest(state, TODAY, NOW).subjectBreakdown.map((item) => item.subject).join("|")).toBe(names);
  });
});

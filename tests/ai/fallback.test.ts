import { describe, expect, it } from "vitest";
import { buildFallback, cleanText, fallbackCoach, fallbackPlan, fallbackRebalance, prioritiseSubjects } from "../../lib/ai/fallback";
import { coachResultSchema } from "../../lib/ai/schemas";
import { createInitialState } from "../../lib/storage";
import { buildContextDigest } from "../../lib/context-digest";
import { buildSampleSessions } from "../../lib/sample-data";
import { makeSession } from "../helpers";
import { NOW, TODAY, digestFrom, sampleDigest } from "./helpers";

function totalMinutes(result: { days: Array<{ items: Array<{ minutes: number }> }> }): number {
  return result.days.reduce((sum, day) => sum + day.items.reduce((s, item) => s + item.minutes, 0), 0);
}

describe("local fallback", () => {
  it("puts neglected subjects first, then the weakest subject", () => {
    const order = prioritiseSubjects(sampleDigest()).map((row) => row.subject);
    expect(order[0]).toBe("Physics"); // 6 days inactive
    expect(order).toEqual(["Physics", "Chemistry", "Maths"]); // then lowest confidence
    const plan = fallbackPlan(sampleDigest());
    expect(plan.days[0].items[0].subject).toBe("Physics");
    expect(plan.days[0].items[0].method).toBe("rebuild");
  });

  it("never plans more than the minutes left this week", () => {
    const digest = sampleDigest();
    for (const result of [fallbackPlan(digest), fallbackRebalance(digest)]) {
      expect(totalMinutes(result)).toBeLessThanOrEqual(digest.remainingGoalMinutes);
      expect(totalMinutes(result)).toBeGreaterThan(0);
    }
  });

  it("plans nothing when the weekly goal is reached or there are no sessions", () => {
    const met = { ...sampleDigest(), remainingGoalMinutes: 0 };
    expect(fallbackPlan(met).days).toEqual([]);
    expect(fallbackPlan(met).warnings.length).toBe(1);
    const empty = buildContextDigest(createInitialState(), TODAY, NOW);
    expect(fallbackPlan(empty).days).toEqual([]);
    expect(fallbackCoach(empty).nextActions.length).toBe(1);
  });

  it("dates start today, run in order and stay within 7 days", () => {
    const dates = fallbackPlan(sampleDigest()).days.map((day) => day.date);
    expect(dates[0]).toBe(TODAY);
    expect(dates.length).toBeLessThanOrEqual(7);
    expect([...dates].sort()).toEqual(dates);
  });

  it("rebalance stops at a close exam date", () => {
    const digest = {
      ...sampleDigest(),
      examProfile: {
        examName: "Mock",
        examDate: "2026-12-20",
        daysRemaining: 2,
        targetOutcome: "",
        intensity: "moderate" as const,
        dailyAvailableMinutes: 60,
      },
    };
    const plan = fallbackRebalance(digest);
    expect(plan.days.length).toBeLessThanOrEqual(2);
  });

  it("is deterministic", () => {
    const digest = digestFrom(buildSampleSessions(TODAY, NOW));
    expect(fallbackPlan(digest)).toEqual(fallbackPlan(digest));
    expect(fallbackRebalance(digest)).toEqual(fallbackRebalance(digest));
    expect(fallbackCoach(digest)).toEqual(fallbackCoach(digest));
  });

  it("always passes the response schema, even for hostile text", () => {
    const hostile = digestFrom([
      makeSession({ subject: "https://youtu.be/abc ".repeat(10), topic: "www.example.com", date: "2026-12-01", selfReportedConfidence: 1 }),
      makeSession({ subject: "\u0007 bell \u0000 and tabs\t\t", date: "2026-12-17" }),
    ]);
    for (const digest of [hostile, digestFrom(buildSampleSessions(TODAY, NOW)), sampleDigest()]) {
      for (const mode of ["plan", "rebalance", "coach"] as const) {
        const result = buildFallback(mode, digest);
        expect(coachResultSchema.safeParse(result).success).toBe(true);
        expect(JSON.stringify(result)).not.toMatch(/https?:\/\/|www\.|youtu\.be|youtube\.com/i);
      }
    }
  });

  it("cleanText removes links and control characters", () => {
    expect(cleanText("Algebra https://youtube.com/watch?v=1 notes", 60)).toBe("Algebra notes");
    expect(cleanText("a\u0000b", 60)).toBe("a b");
  });
});

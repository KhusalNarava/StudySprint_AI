import { describe, expect, it } from "vitest";
import { describeDigest } from "../components/coach/digest-disclosure";
import { dailyPaceMinutes, dailyPaceSentence } from "../components/system/daily-pace";
import { sampleDigest } from "./ai/helpers";

describe("daily pace", () => {
  it("shows about 1 h 26 min a day beside a 10 hour week", () => {
    expect(dailyPaceMinutes(600)).toBe(86);
    expect(dailyPaceSentence(600)).toBe("Goal: 10 h per week - about 1 h 26 min a day");
  });

  it("keeps the weekly goal as the main number", () => {
    expect(dailyPaceSentence(90)).toBe("Goal: 1 h 30 min per week - about 13 min a day");
  });
});

describe("coach digest exam line", () => {
  it("names the exam, the date and the days left", () => {
    const lines = describeDigest({
      ...sampleDigest(),
      examProfile: {
        examName: "Boards",
        examDate: "2026-12-28",
        daysRemaining: 10,
        targetOutcome: "Pass",
        intensity: "moderate",
        dailyAvailableMinutes: 60,
      },
    });
    expect(lines.join(" ")).toContain("Exam: Boards. Date: 2026-12-28. 10 days left.");
  });
});

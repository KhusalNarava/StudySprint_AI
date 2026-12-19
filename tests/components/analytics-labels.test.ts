import { describe, expect, it } from "vitest";
import { joinNames, matrixConclusion } from "@/components/analytics/format";
import { QUADRANT_LABEL, QUADRANT_ORDER } from "@/components/analytics/labels";
import { effortConfidenceMatrix } from "@/lib/analytics";
import { addLocalDays } from "@/lib/date";
import { makeSession } from "../helpers";

const TODAY = "2026-12-18";
const at = (subject: string, daysAgo: number, minutes: number, confidence: 1 | 2 | 3 | 4 | 5) =>
  makeSession({ subject, date: addLocalDays(TODAY, -daysAgo), minutes, selfReportedConfidence: confidence });

describe("analytics plain-language labels", () => {
  it("maps every group id to the owner's glossary wording", () => {
    expect(QUADRANT_ORDER.map((id) => QUADRANT_LABEL[id])).toEqual([
      "High effort, low confidence",
      "Low effort, low confidence",
      "Strong",
      "Efficient",
      "Not enough data yet",
    ]);
  });

  it("joins names for a headline", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C", "D"])).toBe("A, B and 2 more");
  });
});

describe("matrixConclusion", () => {
  it("says there is nothing yet for an empty window", () => {
    expect(matrixConclusion(effortConfidenceMatrix([], TODAY, 30))).toBe("No sessions in this window yet.");
  });

  it("says not enough data when nothing is placed", () => {
    const matrix = effortConfidenceMatrix([at("Alpha", 1, 30, 3)], TODAY, 30);
    expect(matrixConclusion(matrix)).toBe("Not enough data yet to place your subjects into groups.");
  });

  it("names the high effort, low confidence subject first", () => {
    const sessions = [
      at("Alpha", 1, 100, 2),
      at("Alpha", 2, 100, 2),
      at("Bravo", 1, 20, 4),
      at("Bravo", 2, 20, 4),
    ];
    expect(matrixConclusion(effortConfidenceMatrix(sessions, TODAY, 30))).toBe(
      "Alpha got a lot of time, but your confidence is still low.",
    );
  });
});

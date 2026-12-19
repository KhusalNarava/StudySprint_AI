import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUADRANT_LABEL } from "@/components/analytics/labels";
import { effortConfidenceMatrix, formatAverage } from "@/lib/analytics";
import "./_cleanup";
import {
  TODAY,
  logged,
  matrixCells,
  matrixRow,
  matrixTableSubjects,
  openInfo,
  renderAnalytics,
  chooseWindow,
  section,
  seedState,
  setScreenWidth,
} from "./analytics-utils";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Median of the six subjects' minutes is (50 + 120) / 2 = 85.
const FIVE_GROUPS = [
  // Alpha: 300 min (at or above the median), average 2: Effort Trap.
  logged("Alpha", 1, 100, 2),
  logged("Alpha", 2, 100, 2),
  logged("Alpha", 3, 100, 2),
  // Bravo: 40 min (below), average 2: Neglected Risk.
  logged("Bravo", 4, 20, 2),
  logged("Bravo", 5, 20, 2),
  // Charlie: 240 min (above), average 4.5: Stronghold.
  logged("Charlie", 1, 80, 5),
  logged("Charlie", 2, 80, 4),
  logged("Charlie", 3, 40, 5),
  logged("Charlie", 6, 40, 4),
  // Delta: 50 min (below), average 4: High Efficiency.
  logged("Delta", 2, 25, 4),
  logged("Delta", 3, 25, 4),
  // Echo: 120 min (above), average 3: middle confidence, so Developing.
  logged("Echo", 2, 60, 3),
  logged("Echo", 3, 60, 3),
  // Foxtrot: one session only, so Developing / not enough data.
  logged("Foxtrot", 1, 30, 5),
];

const EXPECTED: Record<string, string> = {
  Alpha: "High effort, low confidence",
  Bravo: "Low effort, low confidence",
  Charlie: "Strong",
  Delta: "Efficient",
  Echo: "Not enough data yet",
  Foxtrot: "Not enough data yet",
};

describe("Effort vs. confidence matrix", () => {
  it("names each group for hand-made data, the same as the library and the table", async () => {
    seedState(FIVE_GROUPS);
    await renderAnalytics();

    const matrix = effortConfidenceMatrix(FIVE_GROUPS, TODAY, 30);
    expect(matrix.medianMinutes).toBe(85);
    expect(matrix.subjects.map((item) => [item.subject, item.quadrant])).toEqual([
      ["Alpha", "effort_trap"],
      ["Charlie", "stronghold"],
      ["Echo", "developing"],
      ["Delta", "high_efficiency"],
      ["Bravo", "neglected_risk"],
      ["Foxtrot", "developing"],
    ]);

    // Table order is the library order (most minutes first).
    expect(matrixTableSubjects()).toEqual(matrix.subjects.map((item) => item.subject));
    for (const item of matrix.subjects) {
      const row = matrixRow(item.subject);
      expect(row.getByText(QUADRANT_LABEL[item.quadrant])).toBeInTheDocument();
      expect(row.getByText(EXPECTED[item.subject] ?? "")).toBeInTheDocument();
      const cells = matrixCells(item.subject);
      expect(cells[1]).toBe(String(item.sessions));
      expect(cells[2]).toBe(formatAverage(item.averageConfidence));
    }
  });

  it("explains each placement in plain words with the window's own numbers", async () => {
    seedState(FIVE_GROUPS);
    await renderAnalytics();
    expect(matrixRow("Alpha").getByText("5 h is at or above the median of 1 h 25 min, and average confidence 2 is 2.5 or lower.")).toBeInTheDocument();
    expect(matrixRow("Bravo").getByText("40 min is below the median of 1 h 25 min, and average confidence 2 is 2.5 or lower.")).toBeInTheDocument();
    expect(matrixRow("Charlie").getByText("4 h is at or above the median of 1 h 25 min, and average confidence 4.5 is 3.5 or higher.")).toBeInTheDocument();
    expect(matrixRow("Delta").getByText("50 min is below the median of 1 h 25 min, and average confidence 4 is 3.5 or higher.")).toBeInTheDocument();
    expect(matrixRow("Echo").getByText("Average confidence 3 is between 2.5 and 3.5.")).toBeInTheDocument();
    expect(matrixRow("Foxtrot").getByText("Only 1 session in this window. At least 2 are needed to place a subject.")).toBeInTheDocument();
  });

  it("states the thresholds and the median from the library, a planning aid, and the axes and units", async () => {
    const user = userEvent.setup();
    seedState(FIVE_GROUPS);
    await renderAnalytics();
    await openInfo(user, "Effort vs. confidence");
    const matrix = effortConfidenceMatrix(FIVE_GROUPS, TODAY, 30);
    const region = section("Effort vs. confidence");
    expect(
      screen.getByText(
        new RegExp(
          `at or above the median of 1 h 25 min across your subjects. Low confidence means an average of ${matrix.lowThreshold} or lower, and high confidence means ${matrix.highThreshold} or higher`,
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/planning aid, not a measure of ability/)).toBeInTheDocument();
    expect(region.getByText(/Chart: time studied \(minutes\) against average confidence \(1 to 5\)/)).toBeInTheDocument();
    expect(region.getByRole("columnheader", { name: "Average confidence (of 5)" })).toBeInTheDocument();
    // The chart itself draws both axis titles.
    expect(region.getByText("Time studied in this window (minutes)")).toBeInTheDocument();
    expect(region.getByText("Average confidence (1 to 5)")).toBeInTheDocument();
  });

  it("has a legend with all five groups and a different marker for each", async () => {
    seedState(FIVE_GROUPS);
    await renderAnalytics();
    const legend = within(screen.getByRole("list", { name: "Groups" }));
    expect(legend.getAllByRole("listitem")).toHaveLength(5);
    for (const label of Object.values(QUADRANT_LABEL)) {
      expect(legend.getByText(label)).toBeInTheDocument();
    }
    // One marker per group, each its own SVG shape, so colour is not the only cue.
    const shapes = legend
      .getAllByRole("listitem")
      .map((item) => item.querySelector("svg")?.firstElementChild?.tagName);
    expect(shapes).toEqual(["polygon", "polygon", "rect", "circle", "circle"]);
    const marks = legend.getAllByRole("listitem").map((item) => item.querySelector("svg")?.firstElementChild?.getAttribute("class"));
    expect(new Set(marks).size).toBe(5);
  });

  it("lists only groups that have a subject, and says which groups are empty", async () => {
    seedState(FIVE_GROUPS.filter((item) => item.subject === "Alpha" || item.subject === "Bravo"));
    await renderAnalytics();
    const legend = within(screen.getByRole("list", { name: "Groups" }));
    expect(legend.getAllByRole("listitem")).toHaveLength(2);
    expect(legend.getByText("High effort, low confidence")).toBeInTheDocument();
    expect(legend.getByText("Low effort, low confidence")).toBeInTheDocument();
    expect(screen.getByText(/None in this window: .*Strong.*Efficient/)).toBeInTheDocument();
  });

  it("draws one labelled marker per subject in the chart", async () => {
    seedState(FIVE_GROUPS);
    await renderAnalytics();
    const chart = screen.getByRole("img", { name: /Scatter chart with 6 subjects/ });
    for (const name of Object.keys(EXPECTED)) {
      expect(within(chart).getAllByText(name).length).toBeGreaterThan(0);
    }
    for (const name of Object.values(QUADRANT_LABEL).slice(0, 4)) {
      expect(within(chart).getByText(name)).toBeInTheDocument();
    }
    expect(within(chart).getByText("Median 1 h 25 min")).toBeInTheDocument();
    expect(within(chart).getByText("Low: 2.5")).toBeInTheDocument();
    expect(within(chart).getByText("High: 3.5")).toBeInTheDocument();
  });

  it("says there is not enough data when fewer than two subjects have two sessions", async () => {
    const data = [logged("Alpha", 1, 60, 2), logged("Alpha", 2, 60, 2), logged("Bravo", 1, 30, 4)];
    seedState(data);
    await renderAnalytics();
    const matrix = effortConfidenceMatrix(data, TODAY, 30);
    expect(matrix.subjects.every((item) => item.quadrant === "developing")).toBe(true);
    expect(screen.getByText(/Not enough data yet\. Groups need at least 2 subjects with 2 or more sessions each/)).toBeInTheDocument();
    expect(
      matrixRow("Alpha").getByText("Fewer than 2 subjects have 2 or more sessions in this window, so none is placed yet."),
    ).toBeInTheDocument();
    expect(matrixRow("Bravo").getByText("Only 1 session in this window. At least 2 are needed to place a subject.")).toBeInTheDocument();
  });

  it("uses verified confidence in place of the self rating", async () => {
    const data = [
      logged("Verified", 1, 120, 1, { verifiedConfidence: 5 }),
      logged("Verified", 2, 120, 1, { verifiedConfidence: 5 }),
      logged("Plain", 1, 30, 2),
      logged("Plain", 2, 30, 2),
    ];
    seedState(data);
    await renderAnalytics();
    expect(matrixCells("Verified")[2]).toBe("5");
    expect(matrixRow("Verified").getByText("Strong")).toBeInTheDocument();
    expect(matrixRow("Plain").getByText("Low effort, low confidence")).toBeInTheDocument();
    expect(within(screen.getByRole("progressbar", { name: /Verified/ }).closest("li") as HTMLElement).getByText(/Latest confidence used: 5 of 5/)).toBeInTheDocument();
  });

  it("links each subject to its history", async () => {
    seedState(FIVE_GROUPS);
    await renderAnalytics();
    expect(matrixRow("Alpha").getByRole("link", { name: "Show sessions for Alpha in History" })).toHaveAttribute(
      "href",
      "#history?subject=alpha",
    );
  });

  it("uses the same numbers in the stacked list on a phone", async () => {
    const restore = setScreenWidth(false);
    try {
      seedState(FIVE_GROUPS);
      await renderAnalytics();
      const list = screen.getByRole("list", { name: "Subjects in this window" });
      const first = within(within(list).getAllByRole("listitem")[0]);
      expect(first.getByText("Alpha")).toBeInTheDocument();
      expect(first.getByText("High effort, low confidence")).toBeInTheDocument();
      expect(first.getByText("5 h")).toBeInTheDocument();
      expect(first.getByRole("link", { name: "Show sessions for Alpha in History" })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it("the window selector re-places subjects: a short window leaves too little data", async () => {
    const user = userEvent.setup();
    const data = [
      logged("Alpha", 1, 60, 2),
      logged("Alpha", 20, 60, 2),
      logged("Bravo", 2, 30, 4),
      logged("Bravo", 25, 30, 4),
    ];
    seedState(data);
    await renderAnalytics();
    expect(matrixRow("Alpha").getByText("High effort, low confidence")).toBeInTheDocument();
    expect(matrixRow("Bravo").getByText("Efficient")).toBeInTheDocument();
    expect(screen.queryByText(/Not enough data yet\. Groups need/)).toBeNull();

    await chooseWindow(user, 7);
    expect(matrixRow("Alpha").getByText("Not enough data yet")).toBeInTheDocument();
    expect(matrixRow("Bravo").getByText("Not enough data yet")).toBeInTheDocument();
    expect(screen.getByText(/Not enough data yet\. Groups need/)).toBeInTheDocument();
  });
});
// Fix round 1, group 3: U1-01 (chart text), U1-02 (alerts), U1-04 (first Tab), U1-05 (date ring).
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CHART_TEXT_FILL, truncateMiddle, wrapLabel } from "@/components/analytics/chart-text";
import { StudyApp } from "@/components/providers/study-app";
import { buildSampleSessions } from "@/lib/sample-data";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, fixedNow, renderHistoryApp, seedSessions } from "./provider-test-utils";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  window.location.hash = "";
});

describe("Chart label text (U1-01)", () => {
  it("uses the muted ink design token", () => {
    expect(CHART_TEXT_FILL).toBe("var(--ink-subtle)");
  });

  it("cuts long names in the middle so names that start alike stay different", () => {
    const one = truncateMiddle("Physics Paper 1", 10);
    const two = truncateMiddle("Physics Paper 2", 10);
    expect([...one].length).toBeLessThanOrEqual(10);
    expect(one).not.toBe(two);
    expect(truncateMiddle("Maths", 10)).toBe("Maths");
  });

  it("wraps a name onto two lines and cuts only what still does not fit", () => {
    expect(wrapLabel("Organic Chemistry", 13, 2)).toEqual(["Organic", "Chemistry"]);
    const lines = wrapLabel("Introduction to Organic Chemistry", 13, 2);
    expect(lines).toHaveLength(2);
    expect(lines.every((line) => [...line].length <= 13)).toBe(true);
    expect(wrapLabel("A", 13, 2)).toEqual(["A"]);
  });
});

describe("Workspace alerts (U1-02)", () => {
  it("keeps the Alerts heading and region but not an outer card around the alert cards", async () => {
    window.localStorage.setItem(
      "studysprint_state_v1",
      JSON.stringify({
        ...(await import("@/lib/storage")).createInitialState(),
        sessions: buildSampleSessions(TODAY, fixedNow()),
      }),
    );
    window.location.hash = "#workspace";
    render(<StudyApp now={fixedNow} />);
    const region = await screen.findByRole("region", { name: "Alerts" });
    expect(region.className).not.toContain("border");
    expect(region.className).not.toContain("bg-surface");
    expect(region.querySelectorAll("section").length).toBeGreaterThan(0);
  });
});

describe("Opening a deep link (U1-04)", () => {
  it("does not move focus, so the first Tab can reach the skip link", async () => {
    seedSessions([makeSession({ id: "a", date: "2026-12-15" })]);
    await renderHistoryApp();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("Date fields (U1-05)", () => {
  it("carry a focus ring on the field itself", async () => {
    seedSessions([makeSession({ id: "a", date: "2026-12-15" })]);
    await renderHistoryApp();
    const from = screen.getByLabelText("From date");
    expect(from.className).toContain("focus-within:outline-2");
    expect(from.className).toContain("focus-within:outline-focus-ring");
  });
});

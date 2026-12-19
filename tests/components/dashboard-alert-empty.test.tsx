import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, renderWorkspace, seed } from "./dashboard-utils";

// The real alert rules always give a goal alert while a goal exists, so the empty message is
// reached by replacing the rules with "no alerts".
vi.mock("@/lib/alerts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/alerts")>();
  return { ...original, computeAlerts: () => [] };
});

beforeEach(() => {
  window.localStorage.clear();
});

describe("Alert list with no alerts", () => {
  it("says 'No alerts right now.' in plain words and renders no card or button", async () => {
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })] });
    await renderWorkspace();
    const region = within(screen.getByRole("region", { name: "Alerts" }));
    expect(region.getByText("No alerts right now.")).toBeInTheDocument();
    expect(region.queryByRole("listitem")).not.toBeInTheDocument();
    // Only the "?" note button of the section title; the empty list has no action.
    expect(region.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["How alerts work"]);
  });
});

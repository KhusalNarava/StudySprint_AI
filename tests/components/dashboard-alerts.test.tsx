import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSampleSessions } from "@/lib/sample-data";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, daysAgo, dialog, fillAndSaveEntry, fixedNow, renderWorkspace, seed } from "./dashboard-utils";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function alertsRegion() {
  return within(screen.getByRole("region", { name: "Alerts" }));
}

describe("Smart alerts on the workspace (F6)", () => {
  it("gives every alert a text label and tone, and one 'Log a session' action on the first alert only", async () => {
    seed({ sessions: buildSampleSessions(TODAY, fixedNow()) });
    await renderWorkspace();
    const list = alertsRegion().getAllByRole("listitem");
    expect(list.length).toBeGreaterThanOrEqual(3);
    list.forEach((item, index) => {
      expect(within(item).queryAllByRole("button", { name: /^Log a session/ })).toHaveLength(index === 0 ? 1 : 0);
      expect(within(item).getByText(/^(Heads up|Information|Good news)$/)).toBeInTheDocument();
    });
  });

  it("shows an inactivity alert for a subject last studied 3 days ago and not at 2 days", async () => {
    seed({
      sessions: [
        makeSession({ subject: "Three days", date: daysAgo(3), minutes: 20, selfReportedConfidence: 4 }),
        makeSession({ subject: "Two days", date: daysAgo(2), minutes: 20, selfReportedConfidence: 4 }),
      ],
    });
    await renderWorkspace();
    expect(alertsRegion().getByText(/You haven't studied Three days for 3 days/)).toBeInTheDocument();
    expect(alertsRegion().queryByText(/Two days/)).not.toBeInTheDocument();
  });

  it("makes the alert disappear right after logging that subject", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Zorblax", date: daysAgo(3), minutes: 20, selfReportedConfidence: 4 })] });
    await renderWorkspace();
    expect(alertsRegion().getByText(/You haven't studied Zorblax/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Log a session for Zorblax" }));
    await screen.findByRole("dialog", { name: "Log a session" });
    expect(dialog().getByLabelText(/^Subject/)).toHaveValue("Zorblax");
    await fillAndSaveEntry(user, { minutes: "25", confidence: 4 });

    await waitFor(() => expect(alertsRegion().queryByText(/You haven't studied Zorblax/)).not.toBeInTheDocument());
  });

  it.each(["C++", "Étude"])("uses the real subject name %s in the alert and prefills it", async (name) => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: name, date: daysAgo(4), minutes: 30, selfReportedConfidence: 4 })] });
    await renderWorkspace();
    expect(alertsRegion().getByText(`You haven't studied ${name} for 4 days. Time to revise it!`)).toBeInTheDocument();
    expect(alertsRegion().getByRole("heading", { name: new RegExp(`Time to revisit ${name.replace("+", "\\+")}`) })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `Log a session for ${name}` }));
    await screen.findByRole("dialog", { name: "Log a session" });
    expect(dialog().getByLabelText(/^Subject/)).toHaveValue(name);
  });

  it("opens the form without a subject from the weekly-goal alerts", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Zorblax", date: TODAY, minutes: 30, selfReportedConfidence: 5 })] });
    await renderWorkspace();
    const gap = alertsRegion().getByRole("heading", { name: /Weekly goal/ }).closest("section");
    expect(gap).not.toBeNull();
    await user.click(within(gap as HTMLElement).getByRole("button", { name: "Log a session" }));
    await screen.findByRole("dialog", { name: "Log a session" });
    expect(dialog().getByLabelText(/^Subject/)).toHaveValue("");
  });

  it("shows the goal-reached alert, with its Log action, when the goal is exactly met", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Zorblax", date: TODAY, minutes: 60, selfReportedConfidence: 5 })], weeklyGoalMinutes: 60 });
    await renderWorkspace();
    const met = alertsRegion().getByRole("heading", { name: /Weekly goal reached/ }).closest("section") as HTMLElement;
    expect(within(met).getByText(/Weekly goal reached\. You logged 1 hour against a goal of 1 hour\./)).toBeInTheDocument();
    await user.click(within(met).getByRole("button", { name: "Log a session" }));
    expect(await screen.findByRole("dialog", { name: "Log a session" })).toBeInTheDocument();
  });

  it("changes the goal alert at once when the goal is edited", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Zorblax", date: TODAY, minutes: 90, selfReportedConfidence: 5 })] });
    await renderWorkspace();
    expect(alertsRegion().getByText(/8 hours 30 minutes short of this week's target/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change goal" }));
    const input = screen.getByLabelText("Weekly goal in hours");
    await user.clear(input);
    await user.type(input, "1.5");
    await user.click(screen.getByRole("button", { name: "Save goal" }));

    expect(alertsRegion().queryByText(/short of this week's target/)).not.toBeInTheDocument();
    expect(alertsRegion().getByText(/Weekly goal reached\. You logged 1 hour 30 minutes/)).toBeInTheDocument();
  });

  it("shows a low-confidence alert as a compact row without a button", async () => {
    seed({ sessions: [makeSession({ subject: "Hard topic", date: TODAY, minutes: 30, selfReportedConfidence: 1 })] });
    await renderWorkspace();
    const row = alertsRegion().getByRole("heading", { name: /Confidence is lowest in Hard topic/ }).closest("section") as HTMLElement;
    expect(within(row).queryByRole("button")).toBeNull();
  });
});

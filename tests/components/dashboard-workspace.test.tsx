import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WINDOW_NOTE } from "@/components/dashboard/summary-cards";
import { WorkspaceView } from "@/components/dashboard/workspace-view";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { StudyProvider } from "@/components/providers/study-provider";
import { ToastProvider } from "@/components/ui/toast";
import { formatAverage } from "@/lib/analytics";
import { CHART_MODE_STORAGE_KEY } from "@/lib/chart-data";
import { buildSampleSessions } from "@/lib/sample-data";
import { minutesToHoursLabel } from "@/lib/schemas";
import { minutesBySubject, weakestSubject, weeklyProgress } from "@/lib/selectors";
import { makeSession } from "../helpers";
import "./_cleanup";
import {
  TODAY,
  chartTableRows,
  daysAgo,
  dialog,
  fillAndSaveEntry,
  fixedNow,
  renderWorkspace,
  seed,
  storedState,
} from "./dashboard-utils";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Study workspace: loading and empty states", () => {
  it("shows a skeleton, not the empty state, before saved data is read", () => {
    seed({ sessions: [makeSession({ date: TODAY })] });
    const html = renderToString(
      <ToastProvider>
        <StudyProvider now={fixedNow}>
          <EntryDialogProvider>
            <WorkspaceView />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
    expect(html).toContain("Loading your study workspace");
    expect(html).not.toContain("Log your first session");
    expect(html).not.toContain("Log a session");
  });

  it("with no sessions shows the Today card at zero, two real actions and no fake totals", async () => {
    await renderWorkspace();
    const today = within(screen.getByRole("region", { name: "Today" }));
    expect(today.getByText("0 of 1 subject today")).toBeInTheDocument();
    expect(today.getByText("Log your first session to start your streak.")).toBeInTheDocument();
    expect(today.getByText("No streak yet")).toBeInTheDocument();
    expect(today.getByRole("button", { name: "New session" })).toBeEnabled();
    expect(today.getByRole("button", { name: "Load sample data" })).toBeEnabled();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Last 7 days" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Study time per subject" })).not.toBeInTheDocument();
  });

  it("opens the session form from the Today card", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await user.click(within(screen.getByRole("region", { name: "Today" })).getByRole("button", { name: "New session" }));
    expect(await screen.findByRole("dialog", { name: "New study session" })).toBeInTheDocument();
  });

  it("loads sample data from the second action and shows real numbers from it", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    expect(await screen.findByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByText("Sample data is loaded (fictional)")).toBeInTheDocument();
    expect(screen.queryByText("Log your first session to start your streak.")).not.toBeInTheDocument();
  });
});

describe("Study workspace with sample data", () => {
  it("shows exactly the numbers lib/selectors returns for the same state", async () => {
    const sessions = buildSampleSessions(TODAY, fixedNow());
    seed({ sessions });
    await renderWorkspace();

    const progress = weeklyProgress({ sessions, weeklyGoalMinutes: 600 }, TODAY);
    const bar = screen.getByRole("progressbar", { name: "Studied this week" });
    expect(bar).toHaveAttribute(
      "aria-valuetext",
      `${minutesToHoursLabel(progress.loggedMinutes)} of ${minutesToHoursLabel(progress.goalMinutes)}`,
    );
    const weekly = within(screen.getByRole("region", { name: "Weekly goal" }));
    expect(weekly.getByText(`${minutesToHoursLabel(progress.remainingMinutes)} left to reach it.`)).toBeInTheDocument();
    expect(weekly.getByText(`${progress.percent}%`)).toBeInTheDocument();

    // Last 7 days has its own total and a mini bar chart; the window is explained in its "?" note, not on the card.
    const last7 = screen.getByRole("region", { name: "Last 7 days" });
    // The total counts up, so wait for its last frame.
    expect(await within(last7).findByText(minutesToHoursLabel(progress.loggedMinutes))).toBeInTheDocument();
    expect(within(last7).queryByText(WINDOW_NOTE)).toBeNull();
    await userEvent.setup().click(within(last7).getByRole("button", { name: "How the last 7 days are counted" }));
    // The note is portalled out of the card (fix pass item 1), so look in the whole page.
    expect(screen.getByText(WINDOW_NOTE)).toBeInTheDocument();

    expect(chartTableRows()).toEqual(
      minutesBySubject(sessions, TODAY).map((row) => [row.subject, minutesToHoursLabel(row.minutes)]),
    );

    const weakest = weakestSubject(sessions, TODAY);
    expect(weakest).not.toBeNull();
    const card = screen.getByRole("region", { name: "Weakest subject" });
    expect(within(card).getByText(weakest?.subject ?? "")).toBeInTheDocument();
    expect(within(card).getByText(`${formatAverage(weakest?.averageConfidence ?? 0)} out of 5`)).toBeInTheDocument();
    expect(within(card).getByText(`${weakest?.lowestRating} out of 5`)).toBeInTheDocument();
  });

  it("draws the chart with a one-line conclusion and keeps the data as a hidden table", async () => {
    seed({ sessions: buildSampleSessions(TODAY, fixedNow()) });
    await renderWorkspace();
    const card = within(screen.getByRole("region", { name: "Study time per subject" }));
    const top = minutesBySubject(buildSampleSessions(TODAY, fixedNow()), TODAY)[0];
    expect(card.getByText(new RegExp(`^${top?.subject ?? ""} took \\d+% of your study time this week\\.$`))).toBeInTheDocument();
    expect(screen.queryByText("View the same data as a table")).not.toBeInTheDocument();
    expect(card.getByRole("table", { name: "Study time per subject, last 7 days" })).toBeInTheDocument();
    expect(card.getByRole("table", { name: "Study time per day, last 7 days" })).toBeInTheDocument();
  });

  it("switches between Bars, Donut and Daily and remembers the choice", async () => {
    const user = userEvent.setup();
    seed({ sessions: buildSampleSessions(TODAY, fixedNow()) });
    await renderWorkspace();
    const card = within(screen.getByRole("region", { name: "Study time per subject" }));
    expect(card.getByRole("radio", { name: "Bars" })).toBeChecked();

    await user.click(card.getByRole("radio", { name: "Donut" }));
    expect(card.getByRole("radio", { name: "Donut" })).toBeChecked();
    expect(card.getByText("Total, 7 days")).toBeInTheDocument();
    expect(window.localStorage.getItem(CHART_MODE_STORAGE_KEY)).toBe("donut");

    await user.click(card.getByRole("radio", { name: "Daily" }));
    expect(card.getAllByRole("button", { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun): / })).toHaveLength(7);
    expect(window.localStorage.getItem(CHART_MODE_STORAGE_KEY)).toBe("trend");
  });

  it("starts on the saved chart choice", async () => {
    window.localStorage.setItem(CHART_MODE_STORAGE_KEY, "trend");
    seed({ sessions: buildSampleSessions(TODAY, fixedNow()) });
    await renderWorkspace();
    expect(within(screen.getByRole("region", { name: "Study time per subject" })).getByRole("radio", { name: "Daily" })).toBeChecked();
  });

  it("shows a tooltip with time and share when a bar is focused", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Edge six", date: daysAgo(1), minutes: 90 })] });
    await renderWorkspace();
    const card = within(screen.getByRole("region", { name: "Study time per subject" }));
    await user.tab();
    await user.click(card.getByRole("button", { name: /Edge Six/ }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Edge Six: 1 h 30 min, 100% of your time");
  });
});

describe("Study workspace: window edges and weakest subject", () => {
  it("counts an entry 6 days ago and not one 7 days ago", async () => {
    seed({
      sessions: [
        makeSession({ subject: "Edge six", date: daysAgo(6), minutes: 60 }),
        makeSession({ subject: "Edge seven", date: daysAgo(7), minutes: 90 }),
      ],
    });
    await renderWorkspace();
    // The chart shows subjects in Title Case; the weakest-subject card keeps the name as typed.
    expect(chartTableRows()).toEqual([["Edge Six", "1 h"]]);
    const last7 = screen.getByRole("region", { name: "Last 7 days" });
    expect(await within(last7).findByText("1 h")).toBeInTheDocument();
    const card = screen.getByRole("region", { name: "Weakest subject" });
    expect(within(card).getByText("Edge Six")).toBeInTheDocument();
    expect(within(card).queryByText("Edge seven")).not.toBeInTheDocument();
  });

  it("breaks a tie on average confidence by the lower study time", async () => {
    seed({
      sessions: [
        makeSession({ subject: "Aaa long", date: daysAgo(1), minutes: 120, selfReportedConfidence: 2 }),
        makeSession({ subject: "Bbb short", date: daysAgo(1), minutes: 15, selfReportedConfidence: 1 }),
        makeSession({ subject: "Bbb short", date: daysAgo(2), minutes: 15, selfReportedConfidence: 3 }),
      ],
    });
    await renderWorkspace();
    const card = screen.getByRole("region", { name: "Weakest subject" });
    expect(within(card).getByText("Bbb Short")).toBeInTheDocument();
    expect(within(card).getByText("2 out of 5")).toBeInTheDocument();
    expect(within(card).getByText("1 out of 5")).toBeInTheDocument();
  });

  it("says there is not enough data when nothing falls in the last 7 days, and invents no subject", async () => {
    seed({ sessions: [makeSession({ subject: "Old topic", date: daysAgo(12), minutes: 45 })] });
    await renderWorkspace();
    const card = screen.getByRole("region", { name: "Weakest subject" });
    expect(within(card).getByText("Not enough data yet")).toBeInTheDocument();
    expect(within(card).queryByText("Old topic")).not.toBeInTheDocument();
    expect(screen.getByText(/No study time in the last 7 days yet/)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Bar chart/ })).not.toBeInTheDocument();
  });
});

describe("Study workspace updates at once", () => {
  it("log, edit and delete change the totals and the chart table", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ id: "chem", subject: "Chemistry", date: TODAY, minutes: 60, selfReportedConfidence: 4 })] });
    await renderWorkspace();
    expect(chartTableRows()).toEqual([["Chemistry", "1 h"]]);

    // Add.
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: "New session" }));
    await screen.findByRole("dialog", { name: "New study session" });
    await fillAndSaveEntry(user, { subject: "Biology", minutes: "30", confidence: 3 });
    expect(chartTableRows()).toEqual([
      ["Chemistry", "1 h"],
      ["Biology", "30 min"],
    ]);
    expect(screen.getByRole("progressbar", { name: "Studied this week" })).toHaveAttribute(
      "aria-valuetext",
      "1 h 30 min of 10 h",
    );

    // Edit (in History), then come back.
    await user.click(screen.getByRole("link", { name: "History" }));
    await user.click(await screen.findByRole("button", { name: /^Edit session: Biology/ }));
    const form = dialog();
    const minutes = form.getByLabelText(/^Minutes studied/);
    await user.clear(minutes);
    await user.type(minutes, "45");
    await user.click(form.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("link", { name: "Workspace" }));
    expect(chartTableRows()).toEqual([
      ["Chemistry", "1 h"],
      ["Biology", "45 min"],
    ]);

    // Delete.
    await user.click(screen.getByRole("link", { name: "History" }));
    await user.click(await screen.findByRole("button", { name: /^Delete session: Chemistry/ }));
    await user.click(screen.getByRole("link", { name: "Workspace" }));
    expect(chartTableRows()).toEqual([["Biology", "45 min"]]);
    expect(screen.getByRole("progressbar", { name: "Studied this week" })).toHaveAttribute(
      "aria-valuetext",
      "45 min of 10 h",
    );
    expect(storedState().sessions).toHaveLength(1);
  });
});

describe("Weekly goal (F5)", () => {
  it("shows the goal in hours and saves a decimal goal with a toast, updating progress at once", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 90 })] });
    await renderWorkspace();
    expect(screen.getByText(/of 10 h/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change goal" }));
    const input = screen.getByLabelText("Weekly goal in hours");
    expect(input).toHaveValue("10");
    await user.clear(input);
    await user.type(input, "7.5");
    await user.click(screen.getByRole("button", { name: "Save goal" }));

    expect(storedState().weeklyGoalMinutes).toBe(450);
    expect(screen.getByRole("progressbar", { name: "Studied this week" })).toHaveAttribute(
      "aria-valuetext",
      "1 h 30 min of 7 h 30 min",
    );
    expect(await screen.findByText("Weekly goal saved: 7 h 30 min per week")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Change goal" })).toHaveFocus());
  });

  it.each([
    ["0", "greater than 0"],
    ["", "greater than 0"],
    ["abc", "greater than 0"],
    ["169", "at most 168"],
    ["-2", "greater than 0"],
  ])("rejects %j with a specific message and keeps the saved goal", async (typed, expected) => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })], weeklyGoalMinutes: 300 });
    await renderWorkspace();
    await user.click(screen.getByRole("button", { name: "Change goal" }));
    const input = screen.getByLabelText("Weekly goal in hours");
    await user.clear(input);
    if (typed) await user.type(input, typed);
    await user.click(screen.getByRole("button", { name: "Save goal" }));
    expect(screen.getByText(new RegExp(expected))).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(storedState().weeklyGoalMinutes).toBe(300);
  });

  it("cancel leaves the goal alone", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })], weeklyGoalMinutes: 300 });
    await renderWorkspace();
    await user.click(screen.getByRole("button", { name: "Change goal" }));
    await user.type(screen.getByLabelText("Weekly goal in hours"), "9");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Weekly goal in hours")).not.toBeInTheDocument();
    expect(storedState().weeklyGoalMinutes).toBe(300);
  });
});

describe("Study workspace never uses a browser alert", () => {
  it("does not call window.alert while logging and editing the goal", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })] });
    await renderWorkspace();
    await user.click(screen.getByRole("button", { name: "Change goal" }));
    await user.click(screen.getByRole("button", { name: "Save goal" }));
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

import { formatDisplayDate } from "@/lib/date";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { StudyProvider } from "@/components/providers/study-provider";
import { ToastProvider } from "@/components/ui/toast";
import { buildSampleSessions } from "@/lib/sample-data";
import { normaliseSubjectDisplay } from "@/lib/subject-color";
import "./_cleanup";
import {
  TODAY,
  chooseWindow,
  fixedNow,
  logged,
  matrixTableSubjects,
  openInfo,
  renderAnalytics,
  section,
  seedState,
  setScreenWidth,
  storedState,
  summaryValue,
} from "./analytics-utils";
import { buildTakeaways } from "@/lib/takeaways";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function windowPills() {
  return screen.getByRole("radiogroup", { name: "Change window" });
}

// The window sentence writes its dates like everywhere else in the app (formatDisplayDate).
function windowSentence(days: number, start: string, end: string): string {
  return `Last ${days} days: ${formatDisplayDate(start)} to ${formatDisplayDate(end)}`;
}

describe("Analytics view: states", () => {
  it("shows a calm skeleton, never the empty state, before saved data is read", () => {
    seedState([logged("Physics", 1, 30, 3)]);
    const html = renderToString(
      <ToastProvider>
        <StudyProvider now={fixedNow}>
          <EntryDialogProvider>
            <AnalyticsView />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
    expect(html).toContain("Loading your analytics");
    expect(html).not.toContain("No sessions to analyse");
    expect(html).not.toContain("Last 30 days");
  });

  it("with no sessions shows an intentional empty state, no charts and no numbers", async () => {
    await renderAnalytics();
    expect(screen.getByRole("heading", { level: 2, name: "No sessions to analyse yet" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Takeaways" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add your first session" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load sample data" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText(/Last \d+ days/)).toBeNull();
  });

  it("opens the entry form from the empty state", async () => {
    const user = userEvent.setup();
    await renderAnalytics();
    await user.click(screen.getByRole("button", { name: "Add your first session" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("loads fictional sample data from the empty state and then shows every section", async () => {
    const user = userEvent.setup();
    await renderAnalytics();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    expect(await screen.findByRole("region", { name: "Effort vs. confidence" })).toBeInTheDocument();
    // Takeaways is left out on purpose: with sample data every takeaway repeats an Insights card, so the strip is hidden.
    expect(screen.queryByRole("region", { name: "Takeaways" })).toBeNull();
    for (const name of ["Reporting window", "Revision freshness", "Confidence trend", "Insights"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByText("Sample data is loaded (fictional)")).toBeInTheDocument();
    expect(storedState().sessions.length).toBe(buildSampleSessions(TODAY, fixedNow()).length);
  });

  it("with sample data renders with no console error, no warning and no alert() call", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    expect(await screen.findByRole("region", { name: "Effort vs. confidence" })).toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it("never uses causal or diagnostic wording with sample data", async () => {
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    await screen.findByRole("region", { name: "Insights" });
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/because of|caused|proves|you are failing|lazy|memory retention/i);
    // The estimate is always named as one, and never called a retention score.
    expect(screen.getAllByRole("progressbar", { name: /^Estimated revision freshness/ }).length).toBeGreaterThan(0);
    expect(section("Revision freshness").getByText(/^Estimate only/)).toBeInTheDocument();
  });
});

describe("Analytics view: reporting window", () => {
  it("states the window in words, from the library's window", async () => {
    seedState([logged("Physics", 1, 30, 3)]);
    await renderAnalytics();
    expect(screen.getByText(windowSentence(30, "2026-11-19", "2026-12-18"))).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "30D" })).toBeChecked();
    expect(within(windowPills()).getAllByRole("radio").map((radio) => radio.parentElement?.textContent)).toEqual([
      "7D",
      "14D",
      "30D",
      "90D",
    ]);
  });

  it("changing the window changes the sentence and every summary number, and is saved", async () => {
    const user = userEvent.setup();
    seedState([
      logged("Physics", 2, 30, 3),
      logged("Chemistry", 10, 40, 3),
      logged("Biology", 20, 50, 3),
      logged("History", 45, 60, 3),
      logged("Geography", 75, 70, 3),
    ]);
    await renderAnalytics();

    const expected: Array<[string, string, string, string, string]> = [
      ["7", windowSentence(7, "2026-12-12", "2026-12-18"), "30 min", "1", "1"],
      ["14", windowSentence(14, "2026-12-05", "2026-12-18"), "1 h 10 min", "2", "2"],
      ["30", windowSentence(30, "2026-11-19", "2026-12-18"), "2 h", "3", "3"],
      ["90", windowSentence(90, "2026-09-20", "2026-12-18"), "4 h 10 min", "5", "5"],
    ];
    for (const [days, sentence, time, sessions, subjects] of expected) {
      await chooseWindow(user, Number(days));
      expect(screen.getByText(sentence)).toBeInTheDocument();
      expect(summaryValue("Time studied")).toBe(time);
      expect(summaryValue("Sessions")).toBe(sessions);
      expect(summaryValue("Subjects")).toBe(subjects);
      await waitFor(() => expect(storedState().preferences.analyticsWindowDays).toBe(Number(days)));
    }
  });

  it("starts from the saved window", async () => {
    seedState([logged("Physics", 5, 30, 3), logged("Chemistry", 20, 30, 3)], { analyticsWindowDays: 7 });
    await renderAnalytics();
    expect(screen.getByRole("radio", { name: "7D" })).toBeChecked();
    expect(screen.getByText(windowSentence(7, "2026-12-12", "2026-12-18"))).toBeInTheDocument();
    expect(summaryValue("Sessions")).toBe("1");
  });

  it("keeps an unusual saved window selectable", async () => {
    seedState([logged("Physics", 5, 30, 3)], { analyticsWindowDays: 45 });
    await renderAnalytics();
    expect(screen.getByRole("radio", { name: "45D" })).toBeChecked();
    expect(within(windowPills()).getAllByRole("radio")).toHaveLength(5);
  });

  it("includes day 29 and leaves out day 30 of a 30-day window", async () => {
    seedState([logged("Inside", 29, 60, 3), logged("Outside", 30, 45, 3)]);
    await renderAnalytics();
    expect(summaryValue("Time studied")).toBe("1 h");
    expect(summaryValue("Sessions")).toBe("1");
    expect(summaryValue("Subjects")).toBe("1");
    expect(matrixTableSubjects()).toEqual(["Inside"]);
  });

  it("says so when the window holds no sessions, and revision freshness still lists the history", async () => {
    seedState([logged("Old subject", 40, 45, 3)], { analyticsWindowDays: 7 });
    await renderAnalytics();
    expect(summaryValue("Sessions")).toBe("0");
    expect(screen.getByText(/You have no sessions in this window/)).toBeInTheDocument();
    expect(screen.getByText(/No sessions fall inside this window/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("progressbar", { name: "Estimated revision freshness, Old Subject" })).toBeInTheDocument();
  });

  it("explains which sections use which window", async () => {
    const user = userEvent.setup();
    seedState([logged("Physics", 1, 30, 3)]);
    await renderAnalytics();
    await openInfo(user, "Reporting window");
    expect(screen.getByText(/Revision freshness uses all of your history, and insights use the last 30 days/)).toBeInTheDocument();
  });
});

describe("Analytics view: takeaways", () => {
  it("opens with the library's takeaways, each with one action that opens the log form", async () => {
    const user = userEvent.setup();
    const sessions = [logged("Chemistry", 10, 30, 3), logged("Physics", 0, 30, 3)];
    seedState(sessions);
    await renderAnalytics();
    const expected = buildTakeaways({ sessions, weeklyGoalMinutes: 600 }, TODAY);
    expect(expected.length).toBeGreaterThan(0);
    const region = section("Takeaways");
    const rows = region.getAllByRole("listitem");
    expect(rows).toHaveLength(expected.length);
    for (const item of expected) expect(region.getByText(item.text)).toBeInTheDocument();
    expect(rows.every((row) => within(row).getAllByRole("button").length === 1)).toBe(true);

    await user.click(within(rows[0]).getByRole("button"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("Revise fills the subject into the log form", async () => {
    const user = userEvent.setup();
    // Chemistry was last studied 10 days ago, so it gets a "days since" takeaway with a Revise action.
    seedState([logged("Chemistry", 10, 30, 3), logged("Physics", 0, 30, 3)]);
    await renderAnalytics();
    await user.click(section("Takeaways").getByRole("button", { name: "Revise Chemistry, from takeaways" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText(/^Subject/)).toHaveValue("Chemistry");
  });
});

describe("Analytics view: layout switch", () => {
  it("on a phone-sized screen leaves the chart out and lists the subjects as stacked rows", async () => {
    const restore = setScreenWidth(false);
    try {
      seedState([logged("Physics", 1, 30, 3), logged("Chemistry", 2, 30, 3)]);
      await renderAnalytics();
      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.getByText("The chart needs a wider screen. The list below has the same numbers.")).toBeInTheDocument();
      const list = screen.getByRole("list", { name: "Subjects in this window" });
      expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    } finally {
      restore();
    }
  });

  it("on a wide screen shows the chart with a title and a text alternative, and the table", async () => {
    const restore = setScreenWidth(true);
    try {
      seedState([logged("Physics", 1, 30, 3), logged("Chemistry", 2, 30, 3)]);
      await renderAnalytics();
      expect(screen.getByRole("img", { name: /Scatter chart with 2 subjects.*table below/ })).toBeInTheDocument();
      expect(screen.getByText(/Chart: time studied \(minutes\) against average confidence/)).toBeInTheDocument();
      expect(screen.getByRole("table", { name: /Time studied, average confidence and group/ })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it("every action on the page is a real link or a named button", async () => {
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    await screen.findByRole("region", { name: "Insights" });
    const main = within(screen.getByRole("main"));
    for (const button of main.getAllByRole("button")) {
      expect(button.getAttribute("aria-label") ?? button.textContent ?? "").not.toBe("");
    }
    for (const link of main.getAllByRole("link")) {
      expect(link.getAttribute("href")).toMatch(/^#(history|workspace)/);
    }
  });
});

describe("Analytics view: recorded text", () => {
  it("renders subject names as plain text", async () => {
    const name = "<img src=x onerror=alert(1)> & <b>bold</b>";
    seedState([logged(name, 1, 30, 3), logged(name, 2, 30, 3)]);
    const view = await renderAnalytics();
    expect(view.container.querySelector("img[src='x']")).toBeNull();
    expect(view.container.querySelector("b")).toBeNull();
    // Shown in Title Case: only the letter case of words changes. It is still text, never HTML.
    expect(matrixTableSubjects()).toEqual([normaliseSubjectDisplay(name)]);
  });
});

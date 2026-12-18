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
import "./_cleanup";
import {
  TODAY,
  fixedNow,
  logged,
  matrixTableSubjects,
  renderAnalytics,
  seedState,
  setScreenWidth,
  storedState,
  summaryValue,
} from "./analytics-utils";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function windowSelect() {
  return screen.getByLabelText("Change window");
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
    expect(html).not.toContain("No study entries");
    expect(html).not.toContain("Last 30 days");
  });

  it("with no sessions shows an intentional empty state, no charts and no numbers", async () => {
    await renderAnalytics();
    expect(screen.getByRole("heading", { level: 2, name: "No study entries to analyse yet" })).toBeInTheDocument();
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
    for (const name of ["Reporting window", "Revision freshness", "Confidence trajectory", "Insights"]) {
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
    expect(screen.getAllByText("Estimated revision freshness", { exact: false }).length).toBeGreaterThan(0);
  });
});

describe("Analytics view: reporting window", () => {
  it("states the window in words, from the library's window", async () => {
    seedState([logged("Physics", 1, 30, 3)]);
    await renderAnalytics();
    expect(screen.getByText(windowSentence(30, "2026-11-19", "2026-12-18"))).toBeInTheDocument();
    expect(windowSelect()).toHaveValue("30");
    expect(within(windowSelect()).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Last 7 days",
      "Last 14 days",
      "Last 30 days",
      "Last 60 days",
      "Last 90 days",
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
      ["60", windowSentence(60, "2026-10-20", "2026-12-18"), "3 h", "4", "4"],
      ["90", windowSentence(90, "2026-09-20", "2026-12-18"), "4 h 10 min", "5", "5"],
    ];
    for (const [days, sentence, time, sessions, subjects] of expected) {
      await user.selectOptions(windowSelect(), days);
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
    expect(windowSelect()).toHaveValue("7");
    expect(screen.getByText(windowSentence(7, "2026-12-12", "2026-12-18"))).toBeInTheDocument();
    expect(summaryValue("Sessions")).toBe("1");
  });

  it("keeps an unusual saved window selectable", async () => {
    seedState([logged("Physics", 5, 30, 3)], { analyticsWindowDays: 45 });
    await renderAnalytics();
    expect(windowSelect()).toHaveValue("45");
    expect(screen.getByRole("option", { name: "Last 45 days" })).toBeInTheDocument();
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
    expect(screen.getByRole("progressbar", { name: "Estimated revision freshness, Old subject" })).toBeInTheDocument();
  });

  it("explains which sections use which window", async () => {
    seedState([logged("Physics", 1, 30, 3)]);
    await renderAnalytics();
    expect(screen.getByText(/Revision freshness uses all of your history, and insights use the last 30 days/)).toBeInTheDocument();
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
    expect(matrixTableSubjects()).toEqual([name]);
  });
});

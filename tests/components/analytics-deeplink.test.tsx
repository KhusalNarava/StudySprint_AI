import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { historyHref, readSubjectFromHash } from "@/components/analytics/history-link";
import { StudyApp } from "@/components/providers/study-app";
import { resolveViewId } from "@/components/shell/views";
import { generateInsights } from "@/lib/insights";
import { buildSampleSessions } from "@/lib/sample-data";
import "./_cleanup";
import { TODAY, fixedNow, logged, renderAnalytics, seedState } from "./analytics-utils";
import { historyRows } from "./provider-test-utils";

const FOUR = [
  logged("Chemistry", 3, 40, 3),
  logged("Physics", 2, 60, 2),
  logged("Chemistry", 1, 90, 4),
  logged("Physics", 0, 20, 5),
  logged("Organic Chemistry", 4, 30, 3),
];

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
});

async function renderHistoryAt(hash: string) {
  window.location.hash = hash;
  const view = render(<StudyApp now={fixedNow} />);
  await screen.findByRole("heading", { level: 1, name: "History" });
  await screen.findByText(/Showing \d+ of \d+ sessions?/);
  return view;
}

function subjectSelect() {
  return screen.getByLabelText("Subject") as HTMLSelectElement;
}

function shown() {
  return screen.getByText(/^Showing \d+ of \d+ sessions?/).textContent ?? "";
}

async function changeHash(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("resolveViewId ignores a query after the view name", () => {
  it("finds the view before the question mark", () => {
    expect(resolveViewId("#history?subject=physics")).toBe("history");
    expect(resolveViewId("#history?")).toBe("history");
    expect(resolveViewId("#analytics?x=1&y=2")).toBe("analytics");
    expect(resolveViewId("history?subject=physics")).toBe("history");
  });

  it("still sends odd hashes to the default view", () => {
    for (const hash of ["#__proto__", "#__proto__?subject=x", "#constructor", "#constructor?a=b", "#%E0%A4%A", "#%E0%A4%A?x=1", "#?subject=x", "#", "", "#nope?subject=physics", "#toString"]) {
      expect(resolveViewId(hash)).toBe("workspace");
    }
  });
});

describe("history links", () => {
  it("builds an encoded link", () => {
    expect(historyHref("physics")).toBe("#history?subject=physics");
    expect(historyHref("c++ & c#")).toBe("#history?subject=c%2B%2B%20%26%20c%23");
    expect(historyHref()).toBe("#history");
  });

  it("reads the subject back, normalised, and never throws", () => {
    expect(readSubjectFromHash("#history?subject=physics")).toBe("physics");
    expect(readSubjectFromHash("#history?subject=PHYSICS")).toBe("physics");
    expect(readSubjectFromHash("#history?subject=Organic%20%20Chemistry")).toBe("organic chemistry");
    expect(readSubjectFromHash(historyHref("c++ & c#"))).toBe("c++ & c#");
    expect(readSubjectFromHash("#history")).toBe("");
    expect(readSubjectFromHash("#history?other=1")).toBe("");
    expect(readSubjectFromHash("#history?subject=")).toBe("");
    expect(() => readSubjectFromHash("#history?subject=%E0%A4%A")).not.toThrow();
    expect(() => readSubjectFromHash("#history?subject=%ZZ&subject=%")).not.toThrow();
  });
});

describe("History opens with the subject from the link", () => {
  it("starts filtered to that subject, editable, and Reset filters shows everything", async () => {
    const user = userEvent.setup();
    seedState(FOUR);
    await renderHistoryAt("#history?subject=physics");
    expect(subjectSelect().value).toBe("physics");
    expect(shown()).toContain("Showing 2 of 5 sessions");
    expect(screen.getByText(/1 filter active/)).toBeInTheDocument();
    expect(historyRows()).toHaveLength(2);
    for (const row of historyRows()) {
      expect(row.querySelector("[data-subject-chip]")).toHaveTextContent("Physics");
    }

    // Still editable.
    await user.selectOptions(subjectSelect(), "chemistry");
    expect(shown()).toContain("Showing 2 of 5 sessions");
    // The rows of the old subject fade out first.
    await waitFor(() => expect(historyRows()).toHaveLength(2), { timeout: 4000 });
    expect(historyRows()[0].querySelector("[data-subject-chip]")).toHaveTextContent("Chemistry");

    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(subjectSelect().value).toBe("");
    expect(shown()).toContain("Showing 5 of 5 sessions");
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });

  it("matches a subject with spaces and capitals in the link", async () => {
    seedState(FOUR);
    await renderHistoryAt(historyHref("Organic  Chemistry").replace("organic", "Organic"));
    expect(subjectSelect().value).toBe("organic chemistry");
    expect(shown()).toContain("Showing 1 of 5 sessions");
  });

  it("treats an unknown subject as All", async () => {
    seedState(FOUR);
    await renderHistoryAt("#history?subject=astronomy");
    expect(subjectSelect().value).toBe("");
    expect(shown()).toContain("Showing 5 of 5 sessions");
    expect(screen.queryByText(/filter active/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });

  it("shows everything for a plain #history link", async () => {
    seedState(FOUR);
    await renderHistoryAt("#history");
    expect(shown()).toContain("Showing 5 of 5 sessions");
  });

  it("takes a new subject when the hash changes while History is open, and keeps the filter when it has none", async () => {
    seedState(FOUR);
    await renderHistoryAt("#history?subject=physics");
    await changeHash("#history?subject=chemistry");
    expect(subjectSelect().value).toBe("chemistry");
    expect(shown()).toContain("Showing 2 of 5 sessions");
    await changeHash("#history");
    expect(subjectSelect().value).toBe("chemistry");
  });

  it("keeps the active view highlighted and does not rewrite the query", async () => {
    seedState(FOUR);
    await renderHistoryAt("#history?subject=physics");
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Analytics" })).not.toHaveAttribute("aria-current");
    expect(window.location.hash).toBe("#history?subject=physics");
  });

  it("the History tab link goes to the plain view and leaves the chosen filter alone", async () => {
    const user = userEvent.setup();
    seedState(FOUR);
    await renderHistoryAt("#history?subject=physics");
    await user.click(screen.getByRole("link", { name: "History" }));
    expect(window.location.hash).toBe("#history");
    expect(subjectSelect().value).toBe("physics");
  });
});

describe("Links from the analytics view", () => {
  it("a matrix row link opens History filtered to that subject", async () => {
    const user = userEvent.setup();
    seedState(FOUR);
    await renderAnalytics();
    await user.click(screen.getByRole("link", { name: "Show sessions for Physics in History" }));
    expect(await screen.findByRole("heading", { level: 1, name: "History" })).toBeInTheDocument();
    expect(window.location.hash).toBe("#history?subject=physics");
    expect(subjectSelect().value).toBe("physics");
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("aria-current", "page");
    expect(shown()).toContain("Showing 2 of 5 sessions");
  });

  it("an insight link opens History filtered to the subject the card names", async () => {
    const user = userEvent.setup();
    const sessions = buildSampleSessions(TODAY, fixedNow());
    seedState(sessions);
    await renderAnalytics();
    const card = generateInsights({ sessions, weeklyGoalMinutes: 600 }, TODAY).find((item) => item.action?.subjectKey);
    if (!card?.action?.subjectKey) throw new Error("the sample data should give a subject card");
    const article = within(screen.getByRole("article", { name: card.title }));
    await user.click(article.getByRole("link", { name: /in History$/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "History" })).toBeInTheDocument();
    expect(subjectSelect().value).toBe(card.action.subjectKey);
    expect(screen.getByText(/1 filter active/)).toBeInTheDocument();
  });

  it("the goal card links to the workspace", async () => {
    const user = userEvent.setup();
    // One subject at confidence 3 with the goal not yet met: only the goal-gap rule has something to say.
    const data = [logged("Alpha", 0, 30, 3), logged("Alpha", 1, 30, 3), logged("Alpha", 2, 30, 3)];
    seedState(data);
    await renderAnalytics();
    const cards = generateInsights({ sessions: data, weeklyGoalMinutes: 600 }, TODAY);
    expect(cards.map((card) => card.id)).toEqual(["goal_shift"]);
    const article = within(screen.getByRole("article", { name: cards[0].title }));
    await user.click(article.getByRole("link", { name: "See alerts in your workspace" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Study workspace" })).toBeInTheDocument();
    expect(window.location.hash).toBe("#workspace");
  });
});
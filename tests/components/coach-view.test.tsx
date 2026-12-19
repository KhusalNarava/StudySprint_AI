import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudyApp } from "@/components/providers/study-app";
import { routeForAction } from "@/components/coach/next-actions";
import { PLAN_MAX_BYTES, PLAN_STORAGE_KEY, parseSavedPlan } from "@/components/coach/plan-storage";
import { youtubeSearchUrl } from "@/components/coach/youtube";
import { requestCoach } from "@/lib/ai/client";
import type { CoachSuccess } from "@/lib/ai/schemas";
import { STORAGE_KEY } from "@/lib/storage";
import { makeSession } from "../helpers";
import { fixedNow, seedSessions } from "./provider-test-utils";
import "./_cleanup";

// No test here touches the network: the client helper is replaced.
vi.mock("@/lib/ai/client", () => ({ requestCoach: vi.fn() }));
const mockedCoach = vi.mocked(requestCoach);

const SESSIONS = [
  makeSession({ subject: "Maths", date: "2026-12-17", minutes: 90, selfReportedConfidence: 5, topic: "Limits" }),
  makeSession({ subject: "Physics", date: "2026-12-12", minutes: 40, selfReportedConfidence: 2, topic: "Optics" }),
];

const day = (date: string, subject = "Physics") => ({
  date,
  items: [
    {
      subject,
      topic: "Optics",
      minutes: 30,
      method: "rebuild" as const,
      reason: "Not studied for 6 days.",
      youtubeSearchQuery: "physics optics lesson",
    },
  ],
});

function planResult(source: "ai" | "local", summary = "Start with Physics."): CoachSuccess {
  return { ok: true, source, mode: "plan", summary, days: [day("2026-12-18")], warnings: [] };
}
function rebalanceResult(source: "ai" | "local", summary = "Catch up on Physics."): CoachSuccess {
  return { ok: true, source, mode: "rebalance", summary, days: [day("2026-12-19"), day("2026-12-20")], warnings: [] };
}
function coachResult(source: "ai" | "local", nextActions: string[]): CoachSuccess {
  return { ok: true, source, mode: "coach", answer: "Revise the topic you rate lowest.", nextActions };
}

async function renderCoach(sessions = SESSIONS) {
  seedSessions(sessions);
  window.location.hash = "#coach";
  const user = userEvent.setup();
  const view = render(<StudyApp now={fixedNow} />);
  await screen.findByRole("heading", { level: 1, name: "Coach" });
  await screen.findByRole("button", { name: "Build my plan" });
  return { user, view };
}

const planRegion = () => screen.getByRole("region", { name: "This week's plan" });
const rebalanceRegion = () => screen.getByRole("region", { name: "I fell behind" });
const askRegion = () => screen.getByRole("region", { name: "Ask the coach" });

beforeEach(() => {
  window.localStorage.clear();
  mockedCoach.mockReset();
});

describe("Coach navigation", () => {
  it("is one destination named Coach with the plan purpose line", async () => {
    await renderCoach();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Coach" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("A plan built from your own sessions.")).toBeInTheDocument();
  });
});

describe("This week's plan", () => {
  it("shows a Gemini badge and a YouTube SEARCH link for an AI plan", async () => {
    mockedCoach.mockResolvedValue(planResult("ai"));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Build my plan" }));

    const region = planRegion();
    expect(await within(region).findByText("Gemini")).toBeInTheDocument();
    expect(within(region).queryByText("Offline guidance")).toBeNull();
    expect(within(region).getByText("Start with Physics.")).toBeInTheDocument();

    const link = within(region).getByRole("link", { name: /Search YouTube: physics optics lesson/ });
    expect(link).toHaveAttribute("href", "https://www.youtube.com/results?search_query=physics%20optics%20lesson");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // The digest goes out, the raw sessions never do.
    const [mode, digest] = mockedCoach.mock.calls[0];
    expect(mode).toBe("plan");
    expect(digest).not.toHaveProperty("sessions");
    expect(JSON.stringify(digest)).not.toContain(SESSIONS[0].id);
  });

  it("labels local guidance honestly and never says AI", async () => {
    mockedCoach.mockResolvedValue(planResult("local"));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    const region = planRegion();
    expect(await within(region).findByText("Offline guidance")).toBeInTheDocument();
    expect(within(region).queryByText("Gemini")).toBeNull();
  });

  it("disables the button and shows a loading state while it works", async () => {
    let finish: (value: CoachSuccess) => void = () => {};
    mockedCoach.mockReturnValue(new Promise<CoachSuccess>((resolve) => (finish = resolve)));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    const busy = await within(planRegion()).findByRole("button", { name: "Building your plan" });
    expect(busy).toBeDisabled();
    expect(within(planRegion()).getByRole("status")).toHaveTextContent("Building your plan");
    finish(planResult("local"));
    expect(await within(planRegion()).findByText("Offline guidance")).toBeInTheDocument();
    expect(within(planRegion()).getByRole("button", { name: "Build my plan" })).toBeEnabled();
  });

  it("shows calm local guidance, not an error, when the request throws", async () => {
    mockedCoach.mockRejectedValue(new Error("TypeError: Failed to fetch https://secret.example/boom"));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    const region = planRegion();
    expect(await within(region).findByText("Offline guidance")).toBeInTheDocument();
    expect(within(region).getByText(/could not be reached just now/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Failed to fetch|secret\.example|TypeError/);
  });

  it("saves with Use this plan, survives a reload, and Clear plan removes it", async () => {
    mockedCoach.mockResolvedValue(planResult("ai", "Keep this one."));
    const { user, view } = await renderCoach();
    const before = window.localStorage.getItem(STORAGE_KEY);
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    await user.click(await within(planRegion()).findByRole("button", { name: "Use this plan" }));

    expect(await within(planRegion()).findByRole("heading", { name: "Your saved plan" })).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(PLAN_STORAGE_KEY) ?? "null");
    expect(stored).toMatchObject({ version: 1, source: "ai", plan: { mode: "plan", summary: "Keep this one." } });
    // The main study state is untouched by saving a plan.
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);

    view.unmount();
    window.location.hash = "#coach";
    render(<StudyApp now={fixedNow} />);
    expect(await screen.findByRole("heading", { name: "Your saved plan" })).toBeInTheDocument();
    expect(screen.getByText("Keep this one.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear plan" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Your saved plan" })).toBeNull());
    expect(window.localStorage.getItem(PLAN_STORAGE_KEY)).toBeNull();
  });

  it("does not save anything when the student only dismisses a suggestion", async () => {
    mockedCoach.mockResolvedValue(planResult("local"));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    await user.click(await within(planRegion()).findByRole("button", { name: "Dismiss" }));
    expect(window.localStorage.getItem(PLAN_STORAGE_KEY)).toBeNull();
    expect(within(planRegion()).queryByText("Start with Physics.")).toBeNull();
  });
});

describe("I fell behind", () => {
  async function withSavedPlan() {
    mockedCoach.mockResolvedValueOnce(planResult("ai", "Old plan text."));
    const ctx = await renderCoach();
    await ctx.user.click(screen.getByRole("button", { name: "Build my plan" }));
    await ctx.user.click(await within(planRegion()).findByRole("button", { name: "Use this plan" }));
    await within(planRegion()).findByRole("heading", { name: "Your saved plan" });
    return ctx;
  }

  it("shows the old and the revised plan side by side and keeps the old one on Keep my plan", async () => {
    const { user } = await withSavedPlan();
    mockedCoach.mockResolvedValueOnce(rebalanceResult("local", "New plan text."));
    await user.click(screen.getByRole("button", { name: "Revise my plan" }));

    const region = rebalanceRegion();
    expect(await within(region).findByRole("heading", { name: "Your plan" })).toBeInTheDocument();
    expect(within(region).getByRole("heading", { name: "Revised plan" })).toBeInTheDocument();
    expect(within(region).getByText("Old plan text.")).toBeInTheDocument();
    expect(within(region).getByText("New plan text.")).toBeInTheDocument();
    // Nothing was overwritten yet.
    expect(JSON.parse(window.localStorage.getItem(PLAN_STORAGE_KEY) ?? "{}").plan.summary).toBe("Old plan text.");

    await user.click(within(region).getByRole("button", { name: "Keep my plan" }));
    expect(within(region).queryByText("New plan text.")).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(PLAN_STORAGE_KEY) ?? "{}").plan.summary).toBe("Old plan text.");
    // The revise call carried a one-line summary of the saved plan.
    expect(mockedCoach.mock.calls[1][1].currentPlanSummary).toContain("Old plan text.");
  });

  it("replaces the saved plan only when the student chooses Use this plan", async () => {
    const { user } = await withSavedPlan();
    mockedCoach.mockResolvedValueOnce(rebalanceResult("local", "New plan text."));
    await user.click(screen.getByRole("button", { name: "Revise my plan" }));
    await user.click(await within(rebalanceRegion()).findByRole("button", { name: "Use this plan" }));
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(PLAN_STORAGE_KEY) ?? "{}").plan.summary).toBe("New plan text."),
    );
    expect(JSON.parse(window.localStorage.getItem(PLAN_STORAGE_KEY) ?? "{}").plan.mode).toBe("rebalance");
  });

  it("says so when there is no saved plan to compare with", async () => {
    mockedCoach.mockResolvedValue(rebalanceResult("local"));
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Revise my plan" }));
    expect(await within(rebalanceRegion()).findByText(/no saved plan yet/)).toBeInTheDocument();
  });

  it("hides Use this plan and Keep my plan when nothing can be moved", async () => {
    mockedCoach.mockResolvedValue({
      ok: true,
      source: "local",
      mode: "rebalance",
      summary: "Nothing to rebalance right now.",
      days: [],
      warnings: [],
    });
    const { user } = await renderCoach();
    await user.click(screen.getByRole("button", { name: "Revise my plan" }));
    const region = rebalanceRegion();
    expect(await within(region).findByText("Nothing to rebalance right now.")).toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Use this plan" })).toBeNull();
    expect(within(region).queryByRole("button", { name: "Keep my plan" })).toBeNull();
  });
});

describe("Ask the coach", () => {
  it("caps the question at 500 characters, shows the counter and sends the trimmed question", async () => {
    mockedCoach.mockResolvedValue(coachResult("ai", []));
    const { user } = await renderCoach();
    const box = within(askRegion()).getByRole("textbox", { name: /Your question/ });
    expect(within(askRegion()).getByRole("button", { name: "Ask the coach" })).toBeDisabled();
    await user.click(box);
    await user.paste("x".repeat(650));
    expect((box as HTMLTextAreaElement).value).toHaveLength(500);
    expect(within(askRegion()).getByText("500 of 500 characters")).toBeInTheDocument();

    await user.click(within(askRegion()).getByRole("button", { name: "Ask the coach" }));
    await waitFor(() => expect(mockedCoach).toHaveBeenCalledTimes(1));
    expect(mockedCoach.mock.calls[0][0]).toBe("coach");
    expect(mockedCoach.mock.calls[0][2]).toHaveLength(500);
    expect(await within(askRegion()).findByText("Gemini")).toBeInTheDocument();
  });

  it("turns next steps into buttons that open existing screens", async () => {
    mockedCoach.mockResolvedValue(
      coachResult("local", ["Practise Physics with a short timed recall.", "Log one study session today."]),
    );
    const { user } = await renderCoach();
    await user.type(within(askRegion()).getByRole("textbox", { name: /Your question/ }), "What next?");
    await user.click(within(askRegion()).getByRole("button", { name: "Ask the coach" }));

    expect(await within(askRegion()).findByText("Offline guidance")).toBeInTheDocument();
    const revise = within(askRegion()).getByRole("link", { name: "Revise Physics in History" });
    expect(revise).toHaveAttribute("href", "#history?subject=physics");
    await user.click(within(askRegion()).getByRole("button", { name: "Log a session" }));
    expect(await screen.findByRole("dialog", { name: "Log a session" })).toBeInTheDocument();
  });
});

describe("Empty and disclosure", () => {
  it("explains an empty start and offers sample data or logging", async () => {
    const { user } = await renderCoach([]);
    expect(screen.getByRole("heading", { name: "No sessions yet" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Log a session" }).length).toBeGreaterThan(0);
    // Local guidance still works without sessions.
    mockedCoach.mockResolvedValue({ ok: true, source: "local", mode: "plan", days: [], summary: "Log a few sessions first.", warnings: [] });
    await user.click(screen.getByRole("button", { name: "Build my plan" }));
    expect(await within(planRegion()).findByText("Log a few sessions first.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    expect(await screen.findByText("Sample data loaded")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "No sessions yet" })).toBeNull());
  });

  it("lists what is sent in plain words", async () => {
    const { user } = await renderCoach();
    const region = screen.getByRole("region", { name: "What the coach sees" });
    await user.click(within(region).getByText("Show what is sent"));
    expect(within(region).getByText(/Maths, Physics|Physics, Maths/)).toBeInTheDocument();
    expect(within(region).getByText(/Not sent: your session list and any ids/)).toBeInTheDocument();
  });
});

describe("helpers", () => {
  it("builds a YouTube search URL only, with the query encoded", () => {
    const url = youtubeSearchUrl("c++ & c# loops");
    expect(url).toBe("https://www.youtube.com/results?search_query=c%2B%2B%20%26%20c%23%20loops");
    expect(new URL(url).pathname).toBe("/results");
  });

  it("routes next steps without following their text", () => {
    expect(routeForAction("Revise Physics tonight", ["Maths", "Physics"], true)).toEqual({
      kind: "link",
      href: "#history?subject=physics",
      label: "Revise Physics in History",
    });
    expect(routeForAction("Log one study session", ["Maths"], true)).toEqual({ kind: "log", label: "Log a session" });
    expect(routeForAction("Log one study session", ["Maths"], false)).toMatchObject({ kind: "link", href: "#history" });
    expect(routeForAction("javascript:alert(1)", [], true)).toMatchObject({ kind: "link", href: "#history" });
  });

  it("ignores a saved plan that is broken, too big, has a link, or is the wrong version", () => {
    const good = { version: 1, savedAt: 1, source: "local", plan: { mode: "plan", summary: "ok", days: [], warnings: [] } };
    expect(parseSavedPlan(JSON.stringify(good))).not.toBeNull();
    expect(parseSavedPlan(null)).toBeNull();
    expect(parseSavedPlan("{not json")).toBeNull();
    expect(parseSavedPlan(JSON.stringify({ ...good, version: 2 }))).toBeNull();
    expect(parseSavedPlan(JSON.stringify({ ...good, extra: true }))).toBeNull();
    expect(parseSavedPlan(JSON.stringify({ ...good, plan: { ...good.plan, summary: "see https://evil.example" } }))).toBeNull();
    expect(parseSavedPlan(" ".repeat(PLAN_MAX_BYTES + 1) + JSON.stringify(good))).toBeNull();
    expect(parseSavedPlan('{"__proto__":{"polluted":1},"version":1}')).toBeNull();
  });
});

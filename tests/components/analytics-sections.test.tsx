import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { formatDisplayDate } from "@/lib/date";
import { confidenceTrajectory, revisionFreshness } from "@/lib/analytics";
import { generateInsights, insightsEmptyReason } from "@/lib/insights";
import { buildSampleSessions } from "@/lib/sample-data";
import "./_cleanup";
import { TODAY, chooseWindow, fixedNow, logged, openInfo, renderAnalytics, section, seedState } from "./analytics-utils";

beforeEach(() => {
  window.localStorage.clear();
});

describe("Revision freshness", () => {
  const data = [
    logged("Fresh", 0, 30, 5),
    logged("Stale", 10, 30, 2),
    logged("Mid", 4, 30, 3),
    // Latest confidence is what counts, so the older rating of 1 is ignored.
    logged("Mid", 9, 30, 1),
  ];

  it("lists subjects lowest first with the library's values, dates and confidence used", async () => {
    seedState(data);
    await renderAnalytics();
    const expected = revisionFreshness(data, TODAY);
    expect(expected.map((item) => item.subject)).toEqual(["Stale", "Mid", "Fresh"]);

    const region = section("Revision freshness");
    const bars = region.getAllByRole("progressbar");
    expect(bars.map((bar) => bar.getAttribute("aria-valuenow"))).toEqual(expected.map((item) => String(item.freshness)));
    for (const item of expected) {
      const bar = region.getByRole("progressbar", { name: `Estimated revision freshness, ${item.subject}` });
      expect(bar).toHaveAttribute("aria-valuetext", `${item.freshness} out of 100 (estimate)`);
      const card = bar.closest("li");
      if (!card) throw new Error("no card");
      const days = item.daysSince === 1 ? "1 day" : `${item.daysSince} days`;
      expect(
        within(card).getByText(
          `Last studied ${formatDisplayDate(item.lastStudiedDate)} (${days} ago). Latest confidence used: ${item.latestEffectiveConfidence} of 5.`,
        ),
      ).toBeInTheDocument();
    }
  });

  it("calls the value an estimate, explains what lower means, and never says memory retention", async () => {
    const user = userEvent.setup();
    seedState(data);
    await renderAnalytics();
    await openInfo(user, "Revision freshness");
    const region = section("Revision freshness");
    // The "?" note is portalled out of the section, so it is read from the whole page.
    expect(screen.getByText(/An estimate from how long ago you last studied a subject/)).toBeInTheDocument();
    expect(screen.getByText(/A lower value suggests it may be time to revise/)).toBeInTheDocument();
    expect(screen.getByText(/not a measured memory score/)).toBeInTheDocument();
    expect(screen.queryByText(/retention/i)).toBeNull();
    expect(region.getAllByRole("progressbar", { name: /^Estimated revision freshness/ })).toHaveLength(3);
    expect(region.getByText(/^Estimate only: Stale looks the least fresh/)).toBeInTheDocument();
  });

  it("Revise opens the entry form with that subject filled in", async () => {
    const user = userEvent.setup();
    seedState(data);
    await renderAnalytics();
    await user.click(screen.getByRole("button", { name: "Revise Stale" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText(/^Subject/)).toHaveValue("Stale");
    // Nothing is saved until the student fills in time and confidence and saves.
    expect(dialog.getByLabelText(/^Minutes studied/)).toHaveValue("");
  });

  it("uses the whole history, even for a subject last studied long ago", async () => {
    seedState([logged("Ancient", 200, 30, 3)]);
    await renderAnalytics();
    const bar = section("Revision freshness").getByRole("progressbar", { name: "Estimated revision freshness, Ancient" });
    expect(bar).toHaveAttribute("aria-valuenow", "0");
  });
});

describe("Confidence trend", () => {
  function run(subject: string, ratings: Array<1 | 2 | 3 | 4 | 5>, firstDaysAgo = 12) {
    return ratings.map((rating, index) => logged(subject, firstDaysAgo - index, 30, rating));
  }
  const data = [
    ...run("Rising", [2, 2, 2, 4, 4, 4]),
    ...run("Falling", [4, 4, 4, 2, 2, 2]),
    ...run("Steady", [3, 3, 3, 3, 3, 3]),
    ...run("Starter", [3, 4, 4]),
    ...run("Single", [5]),
  ];

  it("shows the delta with direction in words for subjects with enough sessions", async () => {
    seedState(data);
    await renderAnalytics();
    const region = section("Confidence trend");
    const library = confidenceTrajectory(data, TODAY, 30);
    expect(library.filter((item) => item.status === "ready").map((item) => item.subject).sort()).toEqual(["Falling", "Rising", "Steady"]);

    const rising = within(region.getByText("Rising").closest("li") as HTMLElement);
    expect(rising.getByText("Improving")).toBeInTheDocument();
    expect(rising.getByText("Average confidence 2 before, 4 now (+2, out of 5)")).toBeInTheDocument();
    const falling = within(region.getByText("Falling").closest("li") as HTMLElement);
    expect(falling.getByText("Declining")).toBeInTheDocument();
    expect(falling.getByText("Average confidence 4 before, 2 now (-2, out of 5)")).toBeInTheDocument();
    const steady = within(region.getByText("Steady").closest("li") as HTMLElement);
    expect(steady.getByText("Flat")).toBeInTheDocument();
    expect(steady.getByText("Average confidence 3 before, 3 now (0, out of 5)")).toBeInTheDocument();
  });

  it("shows Building baseline for 2 to 5 sessions and hides one-session subjects", async () => {
    seedState(data);
    await renderAnalytics();
    const region = section("Confidence trend");
    const starter = within(region.getByText("Starter").closest("li") as HTMLElement);
    expect(starter.getByText("Building baseline: 3 of 6 sessions")).toBeInTheDocument();
    expect(region.queryByText("Single")).toBeNull();
    expect(region.getAllByRole("listitem")).toHaveLength(4);
  });

  it("uses calm styling: no danger or success colours", async () => {
    seedState(data);
    await renderAnalytics();
    const html = screen.getByRole("region", { name: "Confidence trend" }).innerHTML;
    expect(html).not.toMatch(/danger|success|warning/);
  });

  it("says there is no trend yet when no subject has two sessions in the window", async () => {
    seedState([logged("Single", 1, 30, 3), logged("Other", 2, 30, 3)]);
    await renderAnalytics();
    expect(
      section("Confidence trend").getByText(/No subject has two or more sessions in this window yet/),
    ).toBeInTheDocument();
  });

  it("follows the chosen window", async () => {
    const user = userEvent.setup();
    seedState(data);
    await renderAnalytics();
    expect(section("Confidence trend").getByText("Rising")).toBeInTheDocument();
    await chooseWindow(user, 7);
    expect(section("Confidence trend").queryByText("Rising")).toBeNull();
    expect(section("Confidence trend").getByText(/No subject has two or more sessions/)).toBeInTheDocument();
  });

  it("counts verified confidence in place of the self rating", async () => {
    seedState(run("Audited", [1, 1, 1, 1, 1, 1]).map((session, index) => (index >= 3 ? { ...session, verifiedConfidence: 4 } : session)));
    await renderAnalytics();
    const row = section("Confidence trend").getByText("Audited").closest("li") as HTMLElement;
    expect(within(row).getByText("Average confidence 1 before, 4 now (+3, out of 5)")).toBeInTheDocument();
    expect(within(row).getByText("Improving")).toBeInTheDocument();
  });
});

describe("Insight cards", () => {
  it("shows every card from the library with its evidence and one real action", async () => {
    const sessions = buildSampleSessions(TODAY, fixedNow());
    seedState(sessions);
    await renderAnalytics();
    const cards = generateInsights({ sessions, weeklyGoalMinutes: 600 }, TODAY);
    expect(cards.length).toBeGreaterThanOrEqual(2);
    expect(cards.length).toBeLessThanOrEqual(3);

    const region = section("Insights");
    expect(region.getAllByRole("article")).toHaveLength(cards.length);
    for (const card of cards) {
      const article = within(region.getByRole("article", { name: card.title }));
      expect(article.getByText(card.body)).toBeInTheDocument();
      for (const line of card.evidence) expect(article.getByText(line)).toBeInTheDocument();
      expect(article.getAllByRole("link")).toHaveLength(card.action ? 1 : 0);
      expect(article.queryAllByRole("button")).toHaveLength(0);
      if (card.action?.kind === "open_alerts") {
        expect(article.getByRole("link", { name: "See alerts in your workspace" })).toHaveAttribute("href", "#workspace");
      } else if (card.action?.subjectKey) {
        const link = article.getByRole("link", { name: /^Show sessions for .+ in History$/ });
        expect(link).toHaveAttribute("href", `#history?subject=${encodeURIComponent(card.action.subjectKey)}`);
      }
    }
  });

  it("keeps wording calm: no causal claims in any card", async () => {
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    const text = section("Insights").getAllByRole("article").map((article) => article.textContent ?? "").join(" ");
    expect(text).not.toMatch(/because of|caused|proves|due to|as a result/i);
    expect(text.length).toBeGreaterThan(100);
  });

  it("always uses the last 30 days, whichever window is chosen", async () => {
    const user = userEvent.setup();
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    const before = section("Insights").getAllByRole("article").map((article) => article.textContent);
    await chooseWindow(user, 7);
    const after = section("Insights").getAllByRole("article").map((article) => article.textContent);
    expect(after).toEqual(before);
    await openInfo(user, "Insights");
    expect(screen.getByText(/They always use the last 30 days, whichever window is chosen above/)).toBeInTheDocument();
  });

  it("with too few sessions says how many are needed and how many exist (D5)", async () => {
    const data = [logged("Alpha", 1, 30, 3), logged("Alpha", 2, 30, 3)];
    seedState(data);
    await renderAnalytics();
    expect(insightsEmptyReason({ sessions: data, weeklyGoalMinutes: 600 }, TODAY)).toEqual({ needed: 3, have: 2 });
    const region = section("Insights");
    expect(region.getByText("Not enough sessions for insights yet")).toBeInTheDocument();
    expect(region.getByText("Insights need at least 3 sessions in the last 30 days. You have 2 so far.")).toBeInTheDocument();
    expect(region.queryByRole("article")).toBeNull();
    expect(region.queryByText("Nothing stands out yet")).toBeNull();
  });

  it("counts only the last 30 days when saying how many sessions exist", async () => {
    const data = [logged("Alpha", 1, 30, 3), logged("Alpha", 40, 30, 3), logged("Alpha", 50, 30, 3)];
    seedState(data);
    await renderAnalytics();
    expect(section("Insights").getByText("Insights need at least 3 sessions in the last 30 days. You have 1 so far.")).toBeInTheDocument();
  });

  it("with enough sessions and no card says Nothing stands out yet (D5)", async () => {
    // One subject at confidence 3, and a weekly goal that is already met: no rule has anything to report.
    const data = [logged("Alpha", 0, 30, 3), logged("Alpha", 1, 30, 3), logged("Alpha", 2, 30, 3)];
    seedState(data, { weeklyGoalMinutes: 60 });
    await renderAnalytics();
    expect(generateInsights({ sessions: data, weeklyGoalMinutes: 60 }, TODAY)).toEqual([]);
    const region = section("Insights");
    expect(region.getByText("Nothing stands out yet")).toBeInTheDocument();
    expect(region.getByText(/You have 3 sessions in the last 30 days/)).toBeInTheDocument();
    expect(region.queryByText(/not enough sessions/i)).toBeNull();
    expect(region.queryByRole("article")).toBeNull();
  });
});

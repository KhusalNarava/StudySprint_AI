import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { buildSampleSessions } from "@/lib/sample-data";
import "./_cleanup";
import { TODAY, fixedNow, logged, renderAnalytics, section, seedState, summaryValue } from "./analytics-utils";

beforeEach(() => {
  window.localStorage.clear();
});

describe("Analytics design pass", () => {
  it("puts each long explanation behind a ? popover that is closed at first and opens on a tap", async () => {
    const user = userEvent.setup();
    seedState(buildSampleSessions(TODAY, fixedNow()));
    await renderAnalytics();
    for (const name of ["Takeaways", "Reporting window", "Effort vs. confidence", "Revision freshness", "Confidence trend", "Insights"]) {
      const button = section(name).getByRole("button", { name: /^How / });
      expect(button, name).toHaveAttribute("aria-expanded", "false");
      expect(section(name).queryByRole("note"), name).toBeNull();
      await user.click(button);
      expect(section(name).getByRole("note"), name).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(section(name).queryByRole("note"), name).toBeNull();
    }
    // The old "How this works" accordions are gone.
    expect(screen.queryByText("How this works")).toBeNull();
  });

  it("keeps the numerals and units together in the summary tiles", async () => {
    seedState([logged("Physics", 1, 250, 3)]);
    await renderAnalytics();
    expect(summaryValue("Time studied")).toBe("4 h 10 min");
  });

  it("draws the trajectory scale as decoration only, with the words kept as text", async () => {
    const data = [2, 2, 2, 4, 4, 4].map((rating, index) => logged("Rising", 12 - index, 30, rating as 2 | 4));
    seedState(data);
    await renderAnalytics();
    const row = within(section("Confidence trend").getByText("Rising").closest("li") as HTMLElement);
    expect(row.getByText("Improving")).toBeInTheDocument();
    expect(row.getByText("Ring: before. Dot: now.").closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("shows an inviting preview of the page when there is no data", async () => {
    await renderAnalytics();
    const preview = screen.getByRole("list", { name: "What this page will show" });
    expect(within(preview).getAllByRole("listitem")).toHaveLength(3);
  });
});

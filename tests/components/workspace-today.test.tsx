import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CELEBRATED_STORAGE_KEY, loadMarkers } from "@/lib/celebrate";
import { celebrateDaily, celebrateWeekly } from "@/lib/confetti";
import { DAILY_GOAL_STORAGE_KEY } from "@/lib/consistency";
import { playChime } from "@/lib/sound";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, daysAgo, fillAndSaveEntry, renderWorkspace, seed, storedState } from "./dashboard-utils";

vi.mock("@/lib/confetti", () => ({
  celebrateDaily: vi.fn(async () => {}),
  celebrateWeekly: vi.fn(async () => {}),
}));
vi.mock("@/lib/sound", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/sound")>();
  return { ...original, playChime: vi.fn(() => true) };
});

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

const todayCard = () => within(screen.getByRole("region", { name: "Today" }));

async function openLogDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(todayCard().getByRole("button", { name: /^(New session|Add another session)$/ }));
  await screen.findByRole("dialog", { name: "New study session" });
}

describe("Today card", () => {
  it("one valid save completes today's goal at once, without leaving the page, and celebrates once", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    expect(todayCard().getByText("0 of 1 subject today")).toBeInTheDocument();

    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Physics", minutes: "30", confidence: 4 });

    expect(window.location.hash).toBe("#workspace");
    expect(todayCard().getByText("1 of 1 subject today")).toBeInTheDocument();
    expect(todayCard().getByText("Today's goal complete")).toBeInTheDocument();
    expect(await screen.findByText("Session logged")).toBeInTheDocument();
    expect(celebrateDaily).toHaveBeenCalledTimes(1);
    expect(celebrateWeekly).not.toHaveBeenCalled();
    expect(playChime).toHaveBeenCalledWith("daily", { enabled: true });
    expect(loadMarkers().days).toEqual([TODAY]);

    // A second subject the same day does not celebrate again.
    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Maths", minutes: "20", confidence: 3 });
    expect(todayCard().getByText("1 of 1 subject today")).toBeInTheDocument();
    expect(celebrateDaily).toHaveBeenCalledTimes(1);
    expect(playChime).toHaveBeenLastCalledWith("session", { enabled: true });
  });

  it("Undo removes the session, puts the card back and lets the goal celebrate again", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Physics", minutes: "30", confidence: 4 });
    expect(todayCard().getByText("Today's goal complete")).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Undo" }));
    expect(storedState().sessions).toHaveLength(0);
    expect(todayCard().getByText("0 of 1 subject today")).toBeInTheDocument();
    expect(loadMarkers().days).toEqual([]);

    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Physics", minutes: "30", confidence: 4 });
    expect(celebrateDaily).toHaveBeenCalledTimes(2);
  });

  it("a backdated save does not count for today and never celebrates", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Physics", minutes: "30", confidence: 4, date: daysAgo(2) });
    expect(todayCard().getByText("0 of 1 subject today")).toBeInTheDocument();
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(CELEBRATED_STORAGE_KEY)).toBeNull();
    expect(playChime).toHaveBeenCalledWith("session", { enabled: true });
  });

  it("loading sample data does not celebrate", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    await user.click(todayCard().getByRole("button", { name: "Load sample data" }));
    await screen.findByText("Sample data is loaded (fictional)");
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(celebrateWeekly).not.toHaveBeenCalled();
    expect(playChime).not.toHaveBeenCalled();
  });

  it("changes the daily goal from 1 to 5 and keeps it", async () => {
    const user = userEvent.setup();
    await renderWorkspace();
    expect(todayCard().getByRole("button", { name: "Lower daily goal" })).toBeDisabled();
    await user.click(todayCard().getByRole("button", { name: "Raise daily goal" }));
    expect(todayCard().getByText("0 of 2 subjects today")).toBeInTheDocument();
    expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("2");
    for (let i = 0; i < 4; i += 1) {
      if (!todayCard().getByRole("button", { name: "Raise daily goal" }).hasAttribute("disabled")) {
        await user.click(todayCard().getByRole("button", { name: "Raise daily goal" }));
      }
    }
    expect(todayCard().getByText("0 of 5 subjects today")).toBeInTheDocument();
    expect(todayCard().getByRole("button", { name: "Raise daily goal" })).toBeDisabled();
  });

  it("shows the streak: yesterday and the day before count while today is still open", async () => {
    seed({
      sessions: [
        makeSession({ subject: "Physics", date: daysAgo(1) }),
        makeSession({ subject: "Physics", date: daysAgo(2) }),
      ],
    });
    await renderWorkspace();
    expect(todayCard().getByText("0 of 1 subject today")).toBeInTheDocument();
    expect(todayCard().getByText("2 days in a row")).toBeInTheDocument();
  });
});

describe("Weekly goal hit", () => {
  it("shows the banner and the big celebration when a save crosses the weekly goal, and Undo hides it", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Physics", date: daysAgo(1), minutes: 30 })], weeklyGoalMinutes: 60 });
    await renderWorkspace();
    expect(screen.queryByText("Weekly goal hit")).not.toBeInTheDocument();

    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Physics", minutes: "30", confidence: 4 });

    expect(await screen.findByText("Weekly goal hit")).toBeInTheDocument();
    expect(celebrateWeekly).toHaveBeenCalledTimes(1);
    expect(celebrateDaily).not.toHaveBeenCalled();
    expect(playChime).toHaveBeenLastCalledWith("weekly", { enabled: true });
    expect(loadMarkers().weeks).toHaveLength(1);

    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.queryByText("Weekly goal hit")).not.toBeInTheDocument());
    expect(loadMarkers().weeks).toEqual([]);
  });

  it("does not celebrate a goal that was already met before the save", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ subject: "Physics", date: daysAgo(1), minutes: 90 })], weeklyGoalMinutes: 60 });
    await renderWorkspace();
    await openLogDialog(user);
    await fillAndSaveEntry(user, { subject: "Maths", minutes: "30", confidence: 4 });
    expect(celebrateWeekly).not.toHaveBeenCalled();
    expect(screen.queryByText("Weekly goal hit")).not.toBeInTheDocument();
  });
});

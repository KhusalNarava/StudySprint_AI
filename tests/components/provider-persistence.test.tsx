import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudyProvider, useStudy, useToday } from "@/components/providers/study-provider";
import { RECOVERY_KEY, STORAGE_KEY } from "@/lib/storage";
import { makeSession } from "../helpers";
import "./_cleanup";
import {
  TODAY,
  fixedNow,
  renderHistoryApp,
  seedSessions,
  storedSessions,
} from "./provider-test-utils";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("StudyProvider: loading and saving", () => {
  it("first render does not depend on localStorage (server and client markup match)", () => {
    seedSessions([makeSession({ subject: "Chemistry" })]);
    function Probe() {
      const { state, hydrated, today } = useStudy();
      return (
        <p>{`hydrated=${hydrated} sessions=${state.sessions.length} today=[${today}]`}</p>
      );
    }
    const html = renderToString(
      <StudyProvider now={fixedNow}>
        <Probe />
      </StudyProvider>,
    );
    expect(html).toContain("hydrated=false");
    expect(html).toContain("sessions=0");
    expect(html).not.toContain(TODAY);
  });

  it("loads saved entries after the first render", async () => {
    seedSessions([makeSession({ subject: "Chemistry", topic: "Acids" })]);
    await renderHistoryApp();
    expect(screen.getByText("Chemistry", { selector: "[data-subject-chip] span" })).toBeInTheDocument();
    expect(screen.getByText("Showing 1 of 1 session")).toBeInTheDocument();
  });

  it("keeps entries after the app is closed and opened again", async () => {
    const user = userEvent.setup();
    const first = await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    const countAfterLoad = storedSessions().length;
    expect(countAfterLoad).toBeGreaterThan(0);
    first.unmount();

    await renderHistoryApp();
    expect(screen.getByText(`Showing ${countAfterLoad} of ${countAfterLoad} sessions`)).toBeInTheDocument();
  });

  it("shows a recovery notice for unreadable saved data, once, and can dismiss it", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(STORAGE_KEY, "{ this is not json");
    await renderHistoryApp();
    expect(screen.getByText(/could not be read/i)).toBeInTheDocument();
    expect(screen.getByText("No sessions yet")).toBeInTheDocument();
    expect(window.localStorage.getItem(RECOVERY_KEY)).toBe("{ this is not json");

    await user.click(screen.getByRole("button", { name: "Dismiss saved-data notice" }));
    expect(screen.queryByText(/could not be read/i)).toBeNull();
  });

  it("warns in plain words when saving fails, and keeps the entry for this visit", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    expect(await screen.findByText(/only kept for this visit/i)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Edit session/ }).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Dismiss save warning" }));
    expect(screen.queryByText(/only kept for this visit/i)).toBeNull();
  });

  it("reconciles with a change made in another tab", async () => {
    await renderHistoryApp();
    expect(screen.getByText("No sessions yet")).toBeInTheDocument();

    seedSessions([makeSession({ subject: "Geography" })]);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    });
    expect(await screen.findByText("Geography", { selector: "[data-subject-chip] span" })).toBeInTheDocument();
  });

  it("ignores storage events for other keys", async () => {
    await renderHistoryApp();
    seedSessions([makeSession({ subject: "Geography" })]);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "something_else" }));
    });
    expect(screen.queryByText("Geography", { selector: "[data-subject-chip] span" })).toBeNull();
  });
});

describe("useToday", () => {
  function TodayProbe() {
    const today = useToday();
    return <p>today is {today}</p>;
  }

  it("returns the local date and refreshes at local midnight", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let current = new Date(2026, 11, 18, 23, 59, 0);
    render(
      <StudyProvider now={() => current}>
        <TodayProbe />
      </StudyProvider>,
    );
    expect(screen.getByText("today is 2026-12-18")).toBeInTheDocument();

    current = new Date(2026, 11, 19, 0, 0, 2);
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });
    expect(screen.getByText("today is 2026-12-19")).toBeInTheDocument();
  });

  it("refreshes when the tab becomes visible again", () => {
    let current = new Date(2026, 11, 18, 9, 0, 0);
    render(
      <StudyProvider now={() => current}>
        <TodayProbe />
      </StudyProvider>,
    );
    expect(screen.getByText("today is 2026-12-18")).toBeInTheDocument();

    current = new Date(2026, 11, 20, 9, 0, 0);
    act(() => {
      fireEvent(document, new Event("visibilitychange"));
    });
    expect(screen.getByText("today is 2026-12-20")).toBeInTheDocument();
  });
});

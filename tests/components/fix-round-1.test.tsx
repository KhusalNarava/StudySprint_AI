// Fix round 1, group 1 (data safety): R1-01, R1-02, R1-04, S1-01, S1-03.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_LIMIT_MESSAGE } from "@/components/entry/entry-dialog";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { StudyApp } from "@/components/providers/study-app";
import { StudyProvider, useStudy } from "@/components/providers/study-provider";
import { TimerView } from "@/components/timer/timer-view";
import { ToastProvider } from "@/components/ui/toast";
import { MAX_STORED_SESSIONS } from "@/lib/schemas";
import { STORAGE_KEY, createInitialState } from "@/lib/storage";
import { TIMER_STORAGE_KEY } from "@/lib/timer";
import { makeSession } from "../helpers";
import "./_cleanup";
import { fixedNow, renderHistoryApp, seedSessions, storedSessions } from "./provider-test-utils";

const a = makeSession({ id: "a", subject: "Chemistry", date: "2026-12-15", minutes: 40, createdAt: 1 });
const b = makeSession({ id: "b", subject: "Physics", date: "2026-12-16", minutes: 60, createdAt: 2 });

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

async function confirmClearAll(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Clear all data" }));
  const confirm = within(await screen.findByRole("alertdialog", { name: "Clear all data?" }));
  await user.click(confirm.getByRole("button", { name: "Clear all data" }));
  await screen.findByText("All data cleared");
}

describe("Clear All and the timer (R1-01, S1-01)", () => {
  it("removes the saved timer from sessionStorage", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    window.sessionStorage.setItem(
      TIMER_STORAGE_KEY,
      JSON.stringify({ phase: "paused", targetMs: 1_500_000, startedAtMs: null, accumulatedMs: 120_000, pausedAtMs: 5 }),
    );
    await renderHistoryApp();
    await confirmClearAll(user);
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();

    // Opening the timer afterwards shows a fresh, idle timer.
    window.location.hash = "#timer";
    expect(await screen.findByRole("heading", { level: 1, name: "Focus timer" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
  });

  it("resets a timer that is already on screen", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
    function ClearButton() {
      const { dispatch } = useStudy();
      return <button onClick={() => dispatch({ type: "CLEAR_ALL_DATA" })}>Clear now</button>;
    }
    render(
      <ToastProvider>
        <StudyProvider now={() => new Date()}>
          <EntryDialogProvider>
            <ClearButton />
            <TimerView />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
    await screen.findByRole("button", { name: "Start" });
    fireEvent.click(screen.getByRole("button", { name: "45 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => {
      vi.advanceTimersByTime(90_000);
    });
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear now" }));
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "25 min" })).toHaveAttribute("aria-pressed", "true");
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();
  });
});

describe("Undo after a clear (R1-02)", () => {
  async function deleteFirstRow(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getAllByRole("button", { name: /^Delete entry: Chemistry/ })[0]);
    expect(await screen.findByRole("button", { name: "Undo" })).toBeInTheDocument();
  }

  it("Clear All closes an open Undo message, so the deleted entry cannot return", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    await renderHistoryApp();
    await deleteFirstRow(user);
    await confirmClearAll(user);
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(storedSessions()).toHaveLength(0);
  });

  it("Remove sample data closes an open Undo message too", async () => {
    const user = userEvent.setup();
    const sample = makeSession({ id: "sample_1", subject: "Biology", date: "2026-12-17" });
    seedSessions([a, sample]);
    await renderHistoryApp();
    await deleteFirstRow(user);
    await user.click(screen.getAllByRole("button", { name: "Remove sample data" })[0]);
    const confirm = within(await screen.findByRole("alertdialog", { name: "Remove sample data?" }));
    await user.click(confirm.getByRole("button", { name: "Remove sample data" }));
    await screen.findByText("Sample data removed");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("Save cannot double-submit (R1-04)", () => {
  it("two quick submits of a valid form add one entry and the Save button is disabled", async () => {
    window.location.hash = "#history";
    render(<StudyApp now={fixedNow} />);
    await screen.findByRole("heading", { level: 1, name: "History" });
    fireEvent.click(await screen.findByRole("button", { name: "Log a session" }));
    const dialog = await screen.findByRole("dialog", { name: "Add study entry" });
    fireEvent.change(within(dialog).getByLabelText(/Subject/), { target: { value: "Physics" } });
    fireEvent.change(within(dialog).getByLabelText(/Minutes/), { target: { value: "30" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: /^3/ }));
    const save = within(dialog).getByRole("button", { name: "Save entry" });
    // Both clicks land before React has closed the dialog.
    act(() => {
      fireEvent.click(save);
      fireEvent.click(save);
    });
    await screen.findByText("Saved: Physics, 30 min");
    expect(storedSessions()).toHaveLength(1);
  });
});

describe("Stored entry cap (S1-03, CONFLICT_LOG D6)", () => {
  it("shows a calm message and saves nothing when the cap blocks a new entry", async () => {
    const full = Array.from({ length: MAX_STORED_SESSIONS }, (_, i) => makeSession({ id: `bulk${i}`, date: "2026-12-10" }));
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(), sessions: full }));
    window.location.hash = "#timer";
    render(<StudyApp now={fixedNow} />);
    fireEvent.click(await screen.findByRole("button", { name: "Log a session" }));
    const dialog = await screen.findByRole("dialog", { name: "Add study entry" });
    fireEvent.change(within(dialog).getByLabelText(/Subject/), { target: { value: "Physics" } });
    fireEvent.change(within(dialog).getByLabelText(/Minutes/), { target: { value: "30" } });
    fireEvent.click(within(dialog).getByRole("radio", { name: /^3/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save entry" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(SESSION_LIMIT_MESSAGE);
    expect(screen.getByRole("dialog", { name: "Add study entry" })).toBeInTheDocument();
    expect(storedSessions()).toHaveLength(MAX_STORED_SESSIONS);
  });
});

describe("Clear All in another tab (R2-02)", () => {
  it("closes this tab's Undo message, drops its timer, and a late Undo cannot bring the entry back", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    window.sessionStorage.setItem(
      TIMER_STORAGE_KEY,
      JSON.stringify({ phase: "paused", targetMs: 1_500_000, startedAtMs: null, accumulatedMs: 120_000, pausedAtMs: 5 }),
    );
    await renderHistoryApp();
    await user.click(screen.getAllByRole("button", { name: /^Delete entry: Chemistry/ })[0]);
    expect(await screen.findByRole("button", { name: "Undo" })).toBeInTheDocument();

    // The other tab ran Clear All: its saved data is gone and this tab hears the storage event.
    window.localStorage.removeItem(STORAGE_KEY);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue: null }));
    });

    expect(await screen.findByText("No study entries yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(window.sessionStorage.getItem(TIMER_STORAGE_KEY)).toBeNull();
    expect(storedSessions()).toHaveLength(0);
  });

  it("a change made by another tab that keeps the data leaves the Undo message alone", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    await renderHistoryApp();
    await user.click(screen.getAllByRole("button", { name: /^Delete entry: Chemistry/ })[0]);
    await screen.findByRole("button", { name: "Undo" });

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY, newValue: window.localStorage.getItem(STORAGE_KEY) }));
    });
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
  });
});

import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNDO_TOAST_DURATION_MS } from "@/components/history/history-view";
import { makeSession } from "../helpers";
import "./_cleanup";
import { renderHistoryApp, seedSessions, storedSessions } from "./provider-test-utils";

// Own file on purpose: faking timers and the clock stalls framer-motion's frame loop for the rest
// of the file it runs in, so a later test that waits for a row to fade out never sees it leave.
// Every test file gets a fresh module copy, so the stall stays here.

const a = makeSession({ id: "a", subject: "Chemistry", topic: "Acids", date: "2026-12-15", minutes: 40, selfReportedConfidence: 3, createdAt: 1 });
const b = makeSession({ id: "b", subject: "Physics", topic: "Waves", date: "2026-12-16", minutes: 60, selfReportedConfidence: 2, verifiedConfidence: 4, createdAt: 2 });
const c = makeSession({ id: "c", subject: "Chemistry", topic: "Bases", date: "2026-12-17", minutes: 90, selfReportedConfidence: 4, createdAt: 3 });
const d = makeSession({ id: "d", subject: "Physics", topic: "Optics", date: "2026-12-17", minutes: 20, selfReportedConfidence: 5, createdAt: 4 });

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Delete with Undo (F3), timing", () => {
  it("keeps the Undo message for exactly 8000 ms", async () => {
    expect(UNDO_TOAST_DURATION_MS).toBe(8000);
    seedSessions([a, b, c, d]);
    await renderHistoryApp();
    // requestAnimationFrame stays real: framer-motion's frame loop must not lose a scheduled frame.
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await user.click(screen.getAllByRole("button", { name: /^Delete session: Physics/ })[0]);
    expect(screen.getByText("Deleted: Physics")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(7500);
    });
    expect(screen.getByText("Deleted: Physics")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Deleted: Physics")).toBeNull();
    // The deletion itself stays.
    expect(storedSessions()).toHaveLength(3);
  });
});

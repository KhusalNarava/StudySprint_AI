import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { UNDO_TOAST_DURATION_MS, HistoryView } from "@/components/history/history-view";
import { StudyProvider } from "@/components/providers/study-provider";
import { ToastProvider } from "@/components/ui/toast";
import { buildSampleSessions } from "@/lib/sample-data";
import { makeSession } from "../helpers";
import "./_cleanup";
import {
  TODAY,
  fixedNow,
  renderHistoryApp,
  seedSessions,
  setScreenWidth,
  storedSessions,
} from "./provider-test-utils";

type User = ReturnType<typeof userEvent.setup>;

// Newest first: d (17 Dec, saved last), c (17 Dec), b (16 Dec), a (15 Dec).
const a = makeSession({ id: "a", subject: "Chemistry", topic: "Acids", date: "2026-12-15", minutes: 40, selfReportedConfidence: 3, createdAt: 1 });
const b = makeSession({ id: "b", subject: "Physics", topic: "Waves", date: "2026-12-16", minutes: 60, selfReportedConfidence: 2, verifiedConfidence: 4, createdAt: 2 });
const c = makeSession({ id: "c", subject: "Chemistry", topic: "Bases", date: "2026-12-17", minutes: 90, selfReportedConfidence: 4, createdAt: 3 });
const d = makeSession({ id: "d", subject: "Physics", topic: "Optics", date: "2026-12-17", minutes: 20, selfReportedConfidence: 5, createdAt: 4 });
const FOUR = [a, b, c, d];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// A row that leaves fades out first; jsdom runs that on a slow frame loop, so give it room.
const SETTLE = { timeout: 4000 };

/** The session rows (not the date headers), top to bottom. A row that is animating out stays listed until it leaves. */
function rows(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("li[data-history-row]"));
}

function rowSubjects(): string[] {
  return rows().map((row) => (row.querySelector("[data-subject-chip]")?.textContent ?? "").trim());
}

function showing(shown: number, total: number) {
  return screen.getByText(`Showing ${shown} of ${total} ${total === 1 ? "session" : "sessions"}`);
}

async function setFrom(value: string) {
  fireEvent.change(screen.getByLabelText("From date"), { target: { value } });
}
async function setTo(value: string) {
  fireEvent.change(screen.getByLabelText("To date"), { target: { value } });
}

describe("History list (F2)", () => {
  it("lists sessions newest first in one list, each row carrying its own date", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    expect(screen.queryByRole("table")).toBeNull();
    const list = screen.getByRole("list", { name: "Study sessions, newest first" });
    expect(within(list).getAllByRole("listitem").filter((item) => item.hasAttribute("data-history-row"))).toHaveLength(4);
    expect(rowSubjects()).toEqual(["Physics", "Chemistry", "Physics", "Chemistry"]);
    const first = rows()[0];
    expect(within(first).getByText("Optics")).toBeInTheDocument();
    expect(first.querySelector("time")).toHaveAttribute("datetime", "2026-12-17");
    expect(showing(4, 4)).toBeInTheDocument();
  });

  it("shows minutes, hours and minutes, and both confidence readings", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    const rowB = rows()[2];
    expect(within(rowB).getByText("1 h")).toBeInTheDocument();
    expect(within(rowB).queryByText("60 min")).toBeNull();
    expect(within(rowB).getByText("self 2, verified 4 (out of 5)")).toBeInTheDocument();
    expect(within(rows()[1]).getByText("1 h 30 min")).toBeInTheDocument();
    expect(within(rows()[0]).getByText("5 of 5 (self-reported)")).toBeInTheDocument();
    // The row shows the short reading; the long wording is for screen readers and the tooltip.
    expect(within(rowB).getByText("2 \u2192 4/5")).toBeInTheDocument();
  });

  it("keeps the same list, content and actions on a phone-sized screen", async () => {
    const restore = setScreenWidth(false);
    try {
      seedSessions(FOUR);
      await renderHistoryApp();
      expect(screen.queryByRole("table")).toBeNull();
      expect(rows()).toHaveLength(4);
      expect(within(rows()[0]).getByText("Optics")).toBeInTheDocument();
      expect(within(rows()[0]).getByRole("button", { name: /^Edit session: Physics/ })).toBeInTheDocument();
      expect(within(rows()[0]).getByRole("button", { name: /^Delete session: Physics/ })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it("groups sessions under date headers that screen readers skip, and gives each subject a glyph chip", async () => {
    seedSessions([...FOUR, makeSession({ id: "t", subject: "Biology", date: TODAY, createdAt: 5 })]);
    await renderHistoryApp();
    // 18 Dec is today, 17 Dec is yesterday, the rest show their date.
    for (const label of ["Today", "Yesterday", "16 Dec 2026", "15 Dec 2026"]) {
      const header = screen.getByText(label, { selector: "li[aria-hidden='true']" });
      expect(header).toBeInTheDocument();
    }
    // Two sessions share 17 Dec, so there are four headers for five sessions, and no extra rows.
    expect(document.querySelectorAll("li[aria-hidden='true']")).toHaveLength(4);
    expect(rows()).toHaveLength(5);
    // The same subject always gets the same glyph (shape) and the same colour.
    const glyph = (row: HTMLElement) => row.querySelector("[data-subject-chip] svg")?.getAttribute("class");
    const colour = (row: HTMLElement) => row.querySelector<SVGElement>("[data-subject-chip] svg")?.style.color;
    const all = rows();
    expect(glyph(all[1])).toBe(glyph(all[3])); // Physics, Physics
    expect(colour(all[1])).toMatch(/^var\(--subject-[1-8]\)$/);
    expect(colour(all[1])).toBe(colour(all[3]));
  });

  it("badges sample entries and leaves real ones unbadged", async () => {
    seedSessions([a, makeSession({ id: "sample_001", subject: "Mathematics" })]);
    await renderHistoryApp();
    expect(screen.getAllByText("Sample")).toHaveLength(2); // banner badge + row badge
    const sampleRow = rows().find((row) => within(row).queryByText("Mathematics"));
    expect(sampleRow && within(sampleRow).getByText("Sample")).toBeTruthy();
    const realRow = rows().find((row) => within(row).queryByText("Chemistry"));
    expect(realRow && within(realRow).queryByText("Sample")).toBeNull();
    expect(screen.getByText("Sample data is loaded (fictional)")).toBeInTheDocument();
  });

  it("names every icon button after its entry and keeps each at least 44px by class", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    const edits = screen.getAllByRole("button", { name: /^Edit session: / });
    const deletes = screen.getAllByRole("button", { name: /^Delete session: / });
    expect(edits).toHaveLength(4);
    expect(deletes).toHaveLength(4);
    for (const button of [...edits, ...deletes]) expect(button.className).toContain("min-h-11");
  });

  it("explains where data is stored", async () => {
    await renderHistoryApp();
    expect(screen.getByText(/stored in this browser on this device/i)).toBeInTheDocument();
    expect(screen.getByText(/clear\s+this site's data/i)).toBeInTheDocument();
  });

  it("shows a skeleton, never the empty state, before saved data is read", () => {
    seedSessions(FOUR);
    const html = renderToString(
      <ToastProvider>
        <StudyProvider now={fixedNow}>
          <EntryDialogProvider>
            <HistoryView />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
    expect(html).toContain("Loading your study history");
    expect(html).not.toContain("No sessions yet");
  });
});

describe("Delete with Undo (F3)", () => {
  async function deleteRow(user: User, subject: string, index = 0) {
    const buttons = screen.getAllByRole("button", { name: new RegExp(`^Delete session: ${subject}`) });
    await user.click(buttons[index]);
  }

  it("deletes at once without a confirm dialog, then Undo restores the same id and position", async () => {
    const user = userEvent.setup();
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    seedSessions(FOUR);
    await renderHistoryApp();
    // Second row from the top is "c" (Chemistry, 17 Dec, 90 min).
    await deleteRow(user, "Chemistry", 0);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(alertSpy).not.toHaveBeenCalled();
    expect(await screen.findByText("Deleted: Chemistry")).toBeInTheDocument();
    expect(storedSessions().map((session) => session.id).sort()).toEqual(["a", "b", "d"]);
    expect(showing(3, 3)).toBeInTheDocument();
    // The removed row fades out first, then leaves the list.
    await waitFor(() => expect(rowSubjects()).toEqual(["Physics", "Physics", "Chemistry"]), SETTLE);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(showing(4, 4)).toBeInTheDocument());
    expect(rowSubjects()).toEqual(["Physics", "Chemistry", "Physics", "Chemistry"]);
    const restored = storedSessions().find((session) => session.id === "c");
    expect(restored).toEqual(c);
    // Position is the original one: second row, with its original topic.
    expect(within(rows()[1]).getByText("Bases")).toBeInTheDocument();
    // A session that comes back while the list is open gets a brief highlight; the others do not.
    expect(rows()[1].querySelector("span[aria-hidden].pointer-events-none")).not.toBeNull();
    expect(rows()[0].querySelector("span[aria-hidden].pointer-events-none")).toBeNull();
  });

  it("keeps the Undo message for exactly 8000 ms", async () => {
    expect(UNDO_TOAST_DURATION_MS).toBe(8000);
    seedSessions(FOUR);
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

  it("deleting the last session shows the empty state", async () => {
    const user = userEvent.setup();
    seedSessions([a]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: /^Delete session: Chemistry/ }));
    expect(await screen.findByText("No sessions yet")).toBeInTheDocument();
    expect(storedSessions()).toHaveLength(0);
  });
});

describe("Filters (F4)", () => {
  it("search matches subject and topic as the student types", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.type(screen.getByLabelText("Search subject or topic"), "optic");
    expect(showing(1, 4)).toBeInTheDocument();
    await waitFor(() => expect(rowSubjects()).toEqual(["Physics"]), SETTLE);
    await user.clear(screen.getByLabelText("Search subject or topic"));
    await user.type(screen.getByLabelText("Search subject or topic"), "chem");
    expect(showing(2, 4)).toBeInTheDocument();
  });

  it("combines subject, dates and search with AND, and shows the active filter count", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.selectOptions(screen.getByLabelText("Subject"), "Physics");
    expect(showing(2, 4)).toBeInTheDocument();
    expect(screen.getByText(/1 filter active/)).toBeInTheDocument();

    await setFrom("2026-12-17");
    expect(showing(1, 4)).toBeInTheDocument();
    expect(screen.getByText(/2 filters active/)).toBeInTheDocument();
    expect(within(rows()[0]).getByText("Optics")).toBeInTheDocument();

    await setTo("2026-12-16");
    // From 17 Dec is after To 16 Dec.
    expect(showing(0, 4)).toBeInTheDocument();

    await setTo("2026-12-17");
    await user.type(screen.getByLabelText("Search subject or topic"), "wave");
    expect(showing(0, 4)).toBeInTheDocument(); // Waves is on 16 Dec, outside the range
    expect(screen.getByText(/4 filters active/)).toBeInTheDocument();
  });

  it("Reset filters shows only while a filter is active and restores everything", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();

    await user.selectOptions(screen.getByLabelText("Subject"), "Chemistry");
    await user.type(screen.getByLabelText("Search subject or topic"), "acid");
    expect(showing(1, 4)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(showing(4, 4)).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue("");
    expect(screen.getByLabelText("Search subject or topic")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });

  it("tells no-results (filters on) apart from no records ever", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.type(screen.getByLabelText("Search subject or topic"), "zzz");
    expect(screen.getByText("No sessions match these filters")).toBeInTheDocument();
    expect(showing(0, 4).textContent).toBe("Showing 0 of 4 sessions. 1 filter active.");
    expect(screen.queryByText("No sessions yet")).toBeNull();
    expect(screen.getByRole("button", { name: "Reset filters" })).toBeInTheDocument();
    // The entries are still saved.
    expect(storedSessions()).toHaveLength(4);
  });

  it("shows two clear actions when there are no records at all", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    expect(screen.getByText("No sessions yet")).toBeInTheDocument();
    expect(screen.queryByText("No sessions match these filters")).toBeNull();
    expect(screen.getByRole("button", { name: "Load sample data" })).toBeInTheDocument();
    // Clear all data stays visible so the page does not jump, but it is off with nothing to clear.
    const clear = screen.getByRole("button", { name: "Clear all data" });
    expect(clear).toBeDisabled();
    expect(clear).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "Add your first session" }));
    expect(await screen.findByRole("dialog", { name: "Log a session" })).toBeInTheDocument();
  });

  it("shows a specific message when From is after To, and does not crash", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    await setFrom("2026-12-17");
    await setTo("2026-12-15");
    expect(screen.getByText(/From date is after the To date/)).toBeInTheDocument();
    expect(screen.getByLabelText("To date")).toHaveAttribute("aria-invalid", "true");
    expect(showing(0, 4)).toBeInTheDocument();
    expect(screen.getByText(/range is backwards/i)).toBeInTheDocument();
  });

  it("filtering never changes the saved data", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    const before = window.localStorage.getItem("studysprint_state_v1");
    await user.selectOptions(screen.getByLabelText("Subject"), "Physics");
    await setFrom("2026-12-16");
    await user.type(screen.getByLabelText("Search subject or topic"), "x");
    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(window.localStorage.getItem("studysprint_state_v1")).toBe(before);
  });

  it("treats a subject filter whose subject is gone as All", async () => {
    const user = userEvent.setup();
    seedSessions([a, makeSession({ id: "sample_001", subject: "Mathematics" })]);
    await renderHistoryApp();
    await user.selectOptions(screen.getByLabelText("Subject"), "Mathematics");
    expect(showing(1, 2)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove sample data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Remove sample data?" }));
    await user.click(confirm.getByRole("button", { name: "Remove sample data" }));
    expect(await screen.findByText("Showing 1 of 1 session")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });
});

describe("Data controls", () => {
  it("loads sample data straight away when there are no entries", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    const expected = buildSampleSessions(TODAY, fixedNow());
    expect(await screen.findByText(`Showing ${expected.length} of ${expected.length} sessions`)).toBeInTheDocument();
    expect(storedSessions().every((session) => session.id.startsWith("sample_"))).toBe(true);
    expect(screen.getByText("Sample data is loaded (fictional)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load sample data" })).toBeNull();
  });

  it("asks first when real entries exist, and cancel changes nothing", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));

    const confirm = within(await screen.findByRole("alertdialog", { name: "Add sample data?" }));
    expect(confirm.getByText(/next to your 2 sessions/)).toBeInTheDocument();
    expect(confirm.getByText(/Your own sessions are not changed/)).toBeInTheDocument();
    await user.click(confirm.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(storedSessions()).toHaveLength(2);
  });

  it("adds sample data next to real entries once confirmed", async () => {
    const user = userEvent.setup();
    seedSessions([a, b]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Add sample data?" }));
    await user.click(confirm.getByRole("button", { name: "Add sample data" }));

    const sampleCount = buildSampleSessions(TODAY, fixedNow()).length;
    await waitFor(() => expect(storedSessions()).toHaveLength(2 + sampleCount));
    expect(storedSessions().filter((session) => !session.id.startsWith("sample_")).map((s) => s.id).sort()).toEqual(["a", "b"]);
  });

  it("removes only the sample entries, after confirming", async () => {
    const user = userEvent.setup();
    seedSessions([a, makeSession({ id: "sample_001", subject: "Mathematics" }), makeSession({ id: "sample_002", subject: "History" })]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Remove sample data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Remove sample data?" }));
    expect(confirm.getByText(/removes the 2 sessions of fictional sample data/)).toBeInTheDocument();
    await user.click(confirm.getByRole("button", { name: "Remove sample data" }));

    await waitFor(() => expect(storedSessions().map((session) => session.id)).toEqual(["a"]));
    expect(screen.queryByText("Sample data is loaded (fictional)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove sample data" })).toBeNull();
  });

  it("does not offer Remove sample data when there are no sample entries", async () => {
    seedSessions([a]);
    await renderHistoryApp();
    expect(screen.queryByRole("button", { name: "Remove sample data" })).toBeNull();
    expect(screen.queryByText("Sample data is loaded (fictional)")).toBeNull();
  });

  it("Clear all states what will be deleted, and cancel keeps everything", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Clear all data" }));

    const confirm = within(await screen.findByRole("alertdialog", { name: "Clear all data?" }));
    expect(confirm.getByText(/deletes all 4 sessions/)).toBeInTheDocument();
    expect(confirm.getByText(/cannot be undone/)).toBeInTheDocument();
    await user.click(confirm.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(storedSessions()).toHaveLength(4);
  });

  it("Clear all empties the saved data after confirming", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Clear all data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Clear all data?" }));
    await user.click(confirm.getByRole("button", { name: "Clear all data" }));

    expect(await screen.findByText("No sessions yet")).toBeInTheDocument();
    expect(storedSessions()).toHaveLength(0);
    expect(await screen.findByText("All data cleared")).toBeInTheDocument();
  });

  it("Clear all also removes the kept copy of unreadable data", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("studysprint_state_v1", "not json");
    await renderHistoryApp();
    expect(window.localStorage.getItem("studysprint_state_v1_recovery")).toBe("not json");
    await user.click(screen.getByRole("button", { name: "Clear all data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Clear all data?" }));
    await user.click(confirm.getByRole("button", { name: "Clear all data" }));
    await screen.findByText("All data cleared");
    expect(window.localStorage.getItem("studysprint_state_v1_recovery")).toBeNull();
  });
});

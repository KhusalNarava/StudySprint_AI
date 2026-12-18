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

function rowSubjects(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => (within(row).getAllByRole("rowheader")[0].textContent ?? "").trim());
}

function showing(shown: number, total: number) {
  return screen.getByText(`Showing ${shown} of ${total} entries`);
}

async function setFrom(value: string) {
  fireEvent.change(screen.getByLabelText("From date"), { target: { value } });
}
async function setTo(value: string) {
  fireEvent.change(screen.getByLabelText("To date"), { target: { value } });
}

describe("History list (F2)", () => {
  it("lists entries newest first in a real table with headers", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Date",
      "Subject",
      "Topic",
      "Time",
      "Confidence",
      "Actions",
    ]);
    expect(rowSubjects()).toEqual(["Physics", "Chemistry", "Physics", "Chemistry"]);
    const first = screen.getAllByRole("row")[1];
    expect(within(first).getByText("Optics")).toBeInTheDocument();
    expect(first.querySelector("time")).toHaveAttribute("datetime", "2026-12-17");
    expect(showing(4, 4)).toBeInTheDocument();
  });

  it("shows minutes, hours and minutes, and both confidence readings", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    const rowB = screen.getAllByRole("row")[3];
    expect(within(rowB).getByText("1 h")).toBeInTheDocument();
    expect(within(rowB).queryByText("60 min")).toBeNull();
    expect(within(rowB).getByText("self 2, verified 4 (out of 5)")).toBeInTheDocument();
    expect(within(screen.getAllByRole("row")[2]).getByText("1 h 30 min")).toBeInTheDocument();
    expect(within(screen.getAllByRole("row")[1]).getByText("5 of 5 (self-reported)")).toBeInTheDocument();
  });

  it("uses stacked rows on a phone-sized screen, with the same content and actions", async () => {
    const restore = setScreenWidth(false);
    try {
      seedSessions(FOUR);
      await renderHistoryApp();
      expect(screen.queryByRole("table")).toBeNull();
      const list = screen.getByRole("list", { name: "Study entries, newest first" });
      const items = within(list).getAllByRole("listitem");
      expect(items).toHaveLength(4);
      expect(within(items[0]).getByText("Optics")).toBeInTheDocument();
      expect(within(items[0]).getByRole("button", { name: /^Edit entry: Physics/ })).toBeInTheDocument();
      expect(within(items[0]).getByRole("button", { name: /^Delete entry: Physics/ })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it("groups entries under date headers that screen readers skip, and gives each subject a glyph chip", async () => {
    seedSessions([...FOUR, makeSession({ id: "t", subject: "Biology", date: TODAY, createdAt: 5 })]);
    await renderHistoryApp();
    // 18 Dec is today, 17 Dec is yesterday, the rest show their date.
    for (const label of ["Today", "Yesterday", "16 Dec 2026", "15 Dec 2026"]) {
      const header = screen.getByText(label, { selector: "td[colspan]" });
      expect(header.closest("tr")).toHaveAttribute("aria-hidden", "true");
    }
    // Two entries share 17 Dec, so there are four headers for five entries, and no extra rows.
    expect(document.querySelectorAll("tr[aria-hidden='true']")).toHaveLength(4);
    expect(document.querySelectorAll("tbody tr[data-history-row]")).toHaveLength(5);
    expect(screen.getAllByRole("row")).toHaveLength(6);
    // The same subject always gets the same glyph colour class.
    const chipColour = (row: HTMLElement) => row.querySelector("svg")?.getAttribute("class");
    const rows = screen.getAllByRole("row").slice(1);
    expect(chipColour(rows[1])).toBe(chipColour(rows[3])); // Physics, Physics
  });

  it("badges sample entries and leaves real ones unbadged", async () => {
    seedSessions([a, makeSession({ id: "sample_001", subject: "Mathematics" })]);
    await renderHistoryApp();
    expect(screen.getAllByText("Sample")).toHaveLength(2); // banner badge + row badge
    const sampleRow = screen.getAllByRole("row").find((row) => within(row).queryByText("Mathematics"));
    expect(sampleRow && within(sampleRow).getByText("Sample")).toBeTruthy();
    const realRow = screen.getAllByRole("row").find((row) => within(row).queryByText("Chemistry"));
    expect(realRow && within(realRow).queryByText("Sample")).toBeNull();
    expect(screen.getByText("Sample data is loaded (fictional)")).toBeInTheDocument();
  });

  it("names every icon button after its entry and keeps each at least 44px by class", async () => {
    seedSessions(FOUR);
    await renderHistoryApp();
    const edits = screen.getAllByRole("button", { name: /^Edit entry: / });
    const deletes = screen.getAllByRole("button", { name: /^Delete entry: / });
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
    expect(html).not.toContain("No study entries yet");
  });
});

describe("Delete with Undo (F3)", () => {
  async function deleteRow(user: User, subject: string, index = 0) {
    const buttons = screen.getAllByRole("button", { name: new RegExp(`^Delete entry: ${subject}`) });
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
    expect(rowSubjects()).toEqual(["Physics", "Physics", "Chemistry"]);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(showing(4, 4)).toBeInTheDocument());
    expect(rowSubjects()).toEqual(["Physics", "Chemistry", "Physics", "Chemistry"]);
    const restored = storedSessions().find((session) => session.id === "c");
    expect(restored).toEqual(c);
    // Position is the original one: second row, with its original topic.
    expect(within(screen.getAllByRole("row")[2]).getByText("Bases")).toBeInTheDocument();
  });

  it("keeps the Undo message for exactly 8000 ms", async () => {
    expect(UNDO_TOAST_DURATION_MS).toBe(8000);
    seedSessions(FOUR);
    await renderHistoryApp();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await user.click(screen.getAllByRole("button", { name: /^Delete entry: Physics/ })[0]);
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

  it("deleting the last entry shows the empty state", async () => {
    const user = userEvent.setup();
    seedSessions([a]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: /^Delete entry: Chemistry/ }));
    expect(await screen.findByText("No study entries yet")).toBeInTheDocument();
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
    expect(rowSubjects()).toEqual(["Physics"]);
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
    expect(within(screen.getAllByRole("row")[1]).getByText("Optics")).toBeInTheDocument();

    await setTo("2026-12-16");
    // From 17 Dec is after To 16 Dec.
    expect(showing(0, 4)).toBeInTheDocument();

    await setTo("2026-12-17");
    await user.type(screen.getByLabelText("Search subject or topic"), "wave");
    expect(showing(0, 4)).toBeInTheDocument(); // Waves is on 16 Dec, outside the range
    expect(screen.getByText(/4 filters active/)).toBeInTheDocument();
  });

  it("Reset Filters shows only while a filter is active and restores everything", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    expect(screen.queryByRole("button", { name: "Reset Filters" })).toBeNull();

    await user.selectOptions(screen.getByLabelText("Subject"), "Chemistry");
    await user.type(screen.getByLabelText("Search subject or topic"), "acid");
    expect(showing(1, 4)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(showing(4, 4)).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue("");
    expect(screen.getByLabelText("Search subject or topic")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Reset Filters" })).toBeNull();
  });

  it("tells no-results (filters on) apart from no records ever", async () => {
    const user = userEvent.setup();
    seedSessions(FOUR);
    await renderHistoryApp();
    await user.type(screen.getByLabelText("Search subject or topic"), "zzz");
    expect(screen.getByText("No entries match these filters")).toBeInTheDocument();
    expect(showing(0, 4).textContent).toBe("Showing 0 of 4 entries. 1 filter active.");
    expect(screen.queryByText("No study entries yet")).toBeNull();
    expect(screen.getByRole("button", { name: "Reset Filters" })).toBeInTheDocument();
    // The entries are still saved.
    expect(storedSessions()).toHaveLength(4);
  });

  it("shows two clear actions when there are no records at all", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    expect(screen.getByText("No study entries yet")).toBeInTheDocument();
    expect(screen.queryByText("No entries match these filters")).toBeNull();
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
    await user.click(screen.getByRole("button", { name: "Reset Filters" }));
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
    expect(await screen.findByText("Showing 1 of 1 entries")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset Filters" })).toBeNull();
  });
});

describe("Data controls", () => {
  it("loads sample data straight away when there are no entries", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    const expected = buildSampleSessions(TODAY, fixedNow());
    expect(await screen.findByText(`Showing ${expected.length} of ${expected.length} entries`)).toBeInTheDocument();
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
    expect(confirm.getByText(/next to your 2 entries/)).toBeInTheDocument();
    expect(confirm.getByText(/Your own entries are not changed/)).toBeInTheDocument();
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
    expect(confirm.getByText(/removes the 2 entries of fictional sample data/)).toBeInTheDocument();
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
    expect(confirm.getByText(/deletes all 4 entries/)).toBeInTheDocument();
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

    expect(await screen.findByText("No study entries yet")).toBeInTheDocument();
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

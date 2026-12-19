import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntryDialogProvider, useEntryDialog } from "@/components/entry/entry-dialog";
import { StudyProvider } from "@/components/providers/study-provider";
import { ToastProvider } from "@/components/ui/toast";
import { makeSession } from "../helpers";
import "./_cleanup";
import {
  TODAY,
  fixedNow,
  renderHistoryApp,
  seedSessions,
  storedSessions,
  historyRows,
} from "./provider-test-utils";

type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function dialog() {
  return within(screen.getByRole("dialog"));
}

async function openForm(user: User) {
  await user.click(screen.getByRole("button", { name: "New session" }));
  await screen.findByRole("dialog", { name: "New study session" });
}

interface FormInput {
  date?: string;
  subject?: string;
  topic?: string;
  minutes?: string;
  confidence?: number;
}

async function fillForm(user: User, input: FormInput) {
  const form = dialog();
  if (input.date !== undefined) {
    fireEvent.change(form.getByLabelText(/^Date/), { target: { value: input.date } });
  }
  if (input.subject !== undefined) await user.type(form.getByLabelText(/^Subject/), input.subject);
  if (input.topic !== undefined) await user.type(form.getByLabelText(/^Topic/), input.topic);
  if (input.minutes !== undefined) await user.type(form.getByLabelText(/^Minutes studied/), input.minutes);
  if (input.confidence !== undefined) {
    await user.click(form.getByRole("radio", { name: String(input.confidence) }));
  }
}

async function submit(user: User) {
  await user.click(dialog().getByRole("button", { name: "Save session" }));
}

describe("Add study entry form (F1)", () => {
  it("opens from the header button with today's date and nothing chosen for confidence", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);

    const date = dialog().getByLabelText(/^Date/);
    expect(date).toHaveValue(TODAY);
    expect(date).toHaveAttribute("max", TODAY);
    expect(dialog().getAllByRole("radio").filter((radio) => (radio as HTMLInputElement).checked)).toHaveLength(0);
  });

  it("saves a valid entry, closes, shows a toast and lists it first", async () => {
    const user = userEvent.setup();
    seedSessions([makeSession({ subject: "Chemistry", date: "2026-12-17" })]);
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { subject: "Biology", topic: "Cells", minutes: "45", confidence: 4 });
    await submit(user);

    expect(await screen.findByText("Biology, 45 min")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    const rows = historyRows();
    // Row 0 is the newest session (today beats yesterday).
    expect(within(rows[0]).getByText("Biology")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Cells")).toBeInTheDocument();
    expect(storedSessions()).toHaveLength(2);
  });

  it("gives focus back to the button that opened it", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    const opener = screen.getByRole("button", { name: "New session" });
    await openForm(user);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("Escape cancels without saving", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { subject: "Biology", minutes: "45", confidence: 4 });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(storedSessions()).toHaveLength(0);
  });

  it.each([
    ["a blank subject", { subject: "   ", minutes: "30", confidence: 3 }, "Enter a subject."],
    ["0 minutes", { subject: "Maths", minutes: "0", confidence: 3 }, "Enter minutes between 1 and 1440."],
    ["-20 minutes", { subject: "Maths", minutes: "-20", confidence: 3 }, "Enter minutes between 1 and 1440."],
    ["45.5 minutes", { subject: "Maths", minutes: "45.5", confidence: 3 }, /whole number/i],
    ["text as minutes", { subject: "Maths", minutes: "abc", confidence: 3 }, /whole number/i],
    ["1441 minutes", { subject: "Maths", minutes: "1441", confidence: 3 }, "Enter minutes between 1 and 1440."],
    ["no confidence", { subject: "Maths", minutes: "30" }, "Choose a confidence rating from 1 to 5."],
    ["a future date", { subject: "Maths", minutes: "30", confidence: 3, date: "2026-12-19" }, "The date cannot be in the future."],
    ["an impossible date", { subject: "Maths", minutes: "30", confidence: 3, date: "2026-02-30" }, /Choose a date\.|real calendar date/],
  ] satisfies Array<[string, FormInput, string | RegExp]>)(
    "refuses %s with an inline message and saves nothing",
    async (_name, input, message) => {
      const user = userEvent.setup();
      const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
      await renderHistoryApp();
      await openForm(user);
      await fillForm(user, input);
      await submit(user);

      const form = dialog();
      expect(await form.findByText(message)).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(storedSessions()).toHaveLength(0);
      expect(alertSpy).not.toHaveBeenCalled();
    },
  );

  it("keeps every typed value after an error and moves focus to the first invalid field", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { topic: "Fractions", minutes: "0", confidence: 2 });
    await submit(user);

    const form = dialog();
    expect(await form.findByText("Enter a subject.")).toBeInTheDocument();
    expect(form.getByLabelText(/^Subject/)).toHaveFocus();
    expect(form.getByLabelText(/^Subject/)).toHaveAttribute("aria-invalid", "true");
    expect(form.getByLabelText(/^Topic/)).toHaveValue("Fractions");
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("0");
    expect(form.getByRole("radio", { name: "2" })).toBeChecked();
  });

  it("moves focus to the minutes field when only minutes is wrong", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { subject: "Maths", minutes: "-20", confidence: 3 });
    await submit(user);
    await dialog().findByText("Enter minutes between 1 and 1440.");
    expect(dialog().getByLabelText(/^Minutes studied/)).toHaveFocus();
  });

  it("clears a field's message when the student edits that field, then saves", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { subject: "Maths", minutes: "0", confidence: 3 });
    await submit(user);
    await dialog().findByText("Enter minutes between 1 and 1440.");

    const minutes = dialog().getByLabelText(/^Minutes studied/);
    await user.clear(minutes);
    await user.type(minutes, "50");
    expect(dialog().queryByText("Enter minutes between 1 and 1440.")).toBeNull();
    await submit(user);
    expect(await screen.findByText("Maths, 50 min")).toBeInTheDocument();
    expect(storedSessions()).toHaveLength(1);
  });

  it("suggests earlier subjects but accepts a new one", async () => {
    const user = userEvent.setup();
    seedSessions([
      makeSession({ subject: "Chemistry" }),
      makeSession({ subject: "History" }),
    ]);
    await renderHistoryApp();
    await openForm(user);
    const subject = dialog().getByLabelText(/^Subject/);
    const listId = subject.getAttribute("list");
    expect(listId).toBeTruthy();
    const options = Array.from(document.querySelectorAll(`datalist[id="${listId}"] option`)).map(
      (option) => option.getAttribute("value"),
    );
    expect(options).toEqual(["Chemistry", "History"]);

    await fillForm(user, { subject: "Brand new subject", minutes: "20", confidence: 1 });
    await submit(user);
    expect(await screen.findByText("Brand new subject, 20 min")).toBeInTheDocument();
  });

  it("renders subject text as text, never as markup", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await openForm(user);
    await fillForm(user, { subject: "<img src=x onerror=alert(1)>", minutes: "20", confidence: 3 });
    await submit(user);
    // History shows the subject in Title Case (<img Src=x ...>), still as plain text.
    expect(await screen.findAllByText(/<img src=x onerror=alert\(1\)>/i)).not.toHaveLength(0);
    expect(document.querySelector("img")).toBeNull();
  });
});

describe("Edit study entry (F3)", () => {
  async function openEdit(user: User, subject: string) {
    await user.click(screen.getByRole("button", { name: new RegExp(`^Edit session: ${subject}`) }));
    await screen.findByRole("dialog", { name: "Edit session" });
  }

  it("opens filled in, and a valid edit changes the row and the stored record", async () => {
    const user = userEvent.setup();
    const original = makeSession({ id: "keep-me", subject: "Chemistry", topic: "Acids", minutes: 30 });
    seedSessions([original]);
    await renderHistoryApp();
    await openEdit(user, "Chemistry");

    const form = dialog();
    expect(form.getByLabelText(/^Subject/)).toHaveValue("Chemistry");
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("30");
    expect(form.getByRole("radio", { name: "3" })).toBeChecked();

    const minutes = form.getByLabelText(/^Minutes studied/);
    await user.clear(minutes);
    await user.type(minutes, "75");
    await user.click(form.getByRole("radio", { name: "5" }));
    await user.click(form.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Updated: Chemistry, 75 min")).toBeInTheDocument();
    const row = historyRows()[0];
    expect(within(row).getByText("1 h 15 min")).toBeInTheDocument();
    expect(within(row).getByText("1 h 15 min")).toBeInTheDocument();
    expect(within(row).getByText("5 of 5 (self-reported)")).toBeInTheDocument();
    const [stored] = storedSessions();
    expect(stored.id).toBe("keep-me");
    expect(stored.minutes).toBe(75);
    expect(stored.createdAt).toBe(original.createdAt);
  });

  it("an invalid edit shows a message and leaves the stored record unchanged", async () => {
    const user = userEvent.setup();
    const original = makeSession({ id: "keep-me", subject: "Chemistry", minutes: 30 });
    seedSessions([original]);
    await renderHistoryApp();
    await openEdit(user, "Chemistry");

    const minutes = dialog().getByLabelText(/^Minutes studied/);
    await user.clear(minutes);
    await user.type(minutes, "-5");
    await user.click(dialog().getByRole("button", { name: "Save changes" }));

    expect(await dialog().findByText("Enter minutes between 1 and 1440.")).toBeInTheDocument();
    expect(storedSessions()).toEqual([original]);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(historyRows()[0]).getByText("30 min")).toBeInTheDocument();
  });
});

describe("Opening the form from another screen", () => {
  function Opener() {
    const { openNew } = useEntryDialog();
    return (
      <button
        type="button"
        onClick={() => openNew({ subject: "Physics", topic: "Waves", minutes: 25, date: "2026-12-16" })}
      >
        Log from timer
      </button>
    );
  }
  function FutureOpener() {
    const { openNew } = useEntryDialog();
    return (
      <button type="button" onClick={() => openNew({ date: "2027-01-01" })}>
        Log future
      </button>
    );
  }

  function setup() {
    return render(
      <ToastProvider>
        <StudyProvider now={fixedNow}>
          <EntryDialogProvider>
            <Opener />
            <FutureOpener />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
  }

  it("fills in the values it is given", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Log from timer" }));
    const form = within(await screen.findByRole("dialog"));
    expect(form.getByLabelText(/^Subject/)).toHaveValue("Physics");
    expect(form.getByLabelText(/^Topic/)).toHaveValue("Waves");
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("25");
    expect(form.getByLabelText(/^Date/)).toHaveValue("2026-12-16");
    expect(form.getAllByRole("radio").some((radio) => (radio as HTMLInputElement).checked)).toBe(false);
  });

  it("falls back to today when the given date is in the future", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Log future" }));
    const form = within(await screen.findByRole("dialog"));
    expect(form.getByLabelText(/^Date/)).toHaveValue(TODAY);
  });
});

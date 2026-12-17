import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, daysAgo, dialog, renderWorkspace, seed, storedState } from "./dashboard-utils";

const NOTE = {
  id: "note-1",
  subject: "Physics",
  topic: "Waves",
  note: "Mix up frequency and period",
  source: "student" as const,
  createdAt: 5,
};

function examSeed(offsetDays: number | null, extra: Record<string, unknown> = {}) {
  seed({
    sessions: [makeSession({ date: TODAY, minutes: 30 })],
    examProfile: {
      enabled: true,
      examName: "Board exam",
      examDate: offsetDays === null ? null : daysAgo(-offsetDays),
      targetOutcome: "85 percent",
      intensity: "steady",
      dailyAvailableMinutes: 90,
      weaknessNotes: [NOTE],
      ...extra,
    },
  });
}

function card() {
  return within(screen.getByRole("region", { name: "Exam" }));
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Exam countdown card", () => {
  it.each([
    [12, "12 days left"],
    [1, "1 day left"],
    [0, "Today"],
    [-3, "Passed"],
  ])("with the exam %i days away shows %s", async (offset, text) => {
    examSeed(offset);
    await renderWorkspace();
    expect(card().getByText(text)).toBeInTheDocument();
    expect(card().getByText("Board exam")).toBeInTheDocument();
    expect(card().getByRole("button", { name: "Edit exam" })).toBeInTheDocument();
  });

  it("shows only a small optional 'Add an exam date' action when no exam is set, with no countdown", async () => {
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })] });
    await renderWorkspace();
    expect(card().getByRole("button", { name: "Add an exam date" })).toBeInTheDocument();
    expect(card().queryByText(/days? left|Today|Passed/)).not.toBeInTheDocument();
    expect(card().queryByRole("button", { name: "Edit exam" })).not.toBeInTheDocument();
  });

  it("is also there with no study entries yet", async () => {
    await renderWorkspace();
    expect(card().getByRole("button", { name: "Add an exam date" })).toBeInTheDocument();
  });

  it("an exam with no date shows its name and no fabricated countdown", async () => {
    examSeed(null);
    await renderWorkspace();
    expect(card().getByText("Board exam")).toBeInTheDocument();
    expect(card().getByText("No date set")).toBeInTheDocument();
    expect(card().queryByText(/days? left/)).not.toBeInTheDocument();
  });
});

describe("Exam dialog", () => {
  it("adds an exam, shows the countdown, returns focus to the new button and sets enabled", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })] });
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Add an exam date" }));
    await screen.findByRole("dialog", { name: "Add an exam" });
    await user.type(dialog().getByLabelText(/^Exam name/), "Chemistry final");
    fireEvent.change(dialog().getByLabelText(/^Exam date/), { target: { value: daysAgo(-10) } });
    await user.type(dialog().getByLabelText(/^Target outcome/), "Grade B");
    await user.selectOptions(dialog().getByLabelText("Study intensity"), "intensive");
    await user.click(dialog().getByRole("button", { name: "Save exam" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(card().getByText("10 days left")).toBeInTheDocument();
    await waitFor(() => expect(card().getByRole("button", { name: "Edit exam" })).toHaveFocus());
    await waitFor(() => expect(storedState().examProfile).toMatchObject({
      enabled: true,
      examName: "Chemistry final",
      examDate: daysAgo(-10),
      targetOutcome: "Grade B",
      intensity: "intensive",
      dailyAvailableMinutes: 120,
    }));
  });

  it("accepts a past date and shows Passed", async () => {
    const user = userEvent.setup();
    seed({ sessions: [makeSession({ date: TODAY, minutes: 30 })] });
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Add an exam date" }));
    await screen.findByRole("dialog");
    await user.type(dialog().getByLabelText(/^Exam name/), "Mock exam");
    fireEvent.change(dialog().getByLabelText(/^Exam date/), { target: { value: daysAgo(5) } });
    await user.click(dialog().getByRole("button", { name: "Save exam" }));
    await waitFor(() => expect(card().getByText("Passed")).toBeInTheDocument());
  });

  it("shows a specific inline error for each bad field, focuses the first, and saves nothing", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Edit exam" }));
    await screen.findByRole("dialog", { name: "Edit exam" });

    const name = dialog().getByLabelText(/^Exam name/);
    await user.clear(name);
    const minutes = dialog().getByLabelText(/^Daily study time/);
    await user.clear(minutes);
    await user.type(minutes, "1.5");
    await user.click(dialog().getByRole("button", { name: "Save exam" }));

    expect(dialog().getByText("Enter a name for the exam.")).toBeInTheDocument();
    expect(dialog().getByText("Daily minutes must be a whole number.")).toBeInTheDocument();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveFocus();
    expect(storedState().examProfile.examName).toBe("Board exam");

    await user.clear(minutes);
    await user.type(minutes, "1441");
    await user.click(dialog().getByRole("button", { name: "Save exam" }));
    expect(dialog().getByText("Enter daily minutes between 1 and 1440.")).toBeInTheDocument();

    await user.clear(minutes);
    await user.type(minutes, "abc");
    await user.click(dialog().getByRole("button", { name: "Save exam" }));
    expect(dialog().getByText("Enter daily minutes between 1 and 1440.")).toBeInTheDocument();
  });

  it("rejects an exam name that is too long", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Edit exam" }));
    const name = await screen.findByLabelText(/^Exam name/);
    await user.clear(name);
    fireEvent.change(name, { target: { value: "x".repeat(101) } });
    await user.click(dialog().getByRole("button", { name: "Save exam" }));
    expect(dialog().getByText(/Exam name must be 100 characters or fewer/)).toBeInTheDocument();
  });

  it("keeps the weakness notes when an exam is edited, and returns focus to Edit exam", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    const opener = card().getByRole("button", { name: "Edit exam" });
    await user.click(opener);
    const name = await screen.findByLabelText(/^Exam name/);
    await user.clear(name);
    await user.type(name, "Board exam, paper 2");
    await user.click(dialog().getByRole("button", { name: "Save exam" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(card().getByText("Board exam, paper 2")).toBeInTheDocument();
    await waitFor(() => expect(storedState().examProfile.examName).toBe("Board exam, paper 2"));
    expect(storedState().examProfile.weaknessNotes).toEqual([NOTE]);
    await waitFor(() => expect(card().getByRole("button", { name: "Edit exam" })).toHaveFocus());
  });

  it("opens filled with the saved values, and Cancel changes nothing", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Edit exam" }));
    await screen.findByRole("dialog");
    expect(dialog().getByLabelText(/^Exam name/)).toHaveValue("Board exam");
    expect(dialog().getByLabelText(/^Exam date/)).toHaveValue(daysAgo(-10));
    expect(dialog().getByLabelText(/^Target outcome/)).toHaveValue("85 percent");
    expect(dialog().getByLabelText("Study intensity")).toHaveValue("steady");
    expect(dialog().getByLabelText(/^Daily study time/)).toHaveValue("90");
    await user.type(dialog().getByLabelText(/^Exam name/), " changed");
    await user.click(dialog().getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(card().getByText("Board exam")).toBeInTheDocument();
    expect(card().getByRole("button", { name: "Edit exam" })).toHaveFocus();
  });
});

describe("Remove exam", () => {
  it("asks first, and Cancel keeps the exam", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Remove exam" }));
    expect(await screen.findByRole("alertdialog", { name: "Remove exam?" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(card().getByText("10 days left")).toBeInTheDocument();
    expect(storedState().examProfile.enabled).toBe(true);
  });

  it("confirm sets enabled to false, shows the add action, keeps weakness notes and moves focus there", async () => {
    const user = userEvent.setup();
    examSeed(10);
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Remove exam" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Remove exam?" })).getByRole("button", { name: "Remove exam" }));

    await waitFor(() => expect(card().getByRole("button", { name: "Add an exam date" })).toBeInTheDocument());
    expect(card().queryByText(/days left/)).not.toBeInTheDocument();
    await waitFor(() => expect(card().getByRole("button", { name: "Add an exam date" })).toHaveFocus());
    await waitFor(() => expect(storedState().examProfile.enabled).toBe(false));
    expect(storedState().examProfile.weaknessNotes).toEqual([NOTE]);
  });

  it("opens blank after a removal, so old text does not come back", async () => {
    const user = userEvent.setup();
    examSeed(10, { enabled: false });
    await renderWorkspace();
    await user.click(card().getByRole("button", { name: "Add an exam date" }));
    await screen.findByRole("dialog", { name: "Add an exam" });
    expect(dialog().getByLabelText(/^Exam name/)).toHaveValue("");
    expect(dialog().getByLabelText(/^Exam date/)).toHaveValue("");
    expect(dialog().getByLabelText(/^Target outcome/)).toHaveValue("");
  });
});

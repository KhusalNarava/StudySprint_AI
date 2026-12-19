import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { celebrateDaily } from "@/lib/confetti";
import { STORAGE_KEY, createInitialState, loadState } from "@/lib/storage";
import type { StudySession, Syllabus } from "@/lib/types";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, renderHistoryApp } from "./provider-test-utils";

vi.mock("@/lib/confetti", () => ({
  celebrateDaily: vi.fn(async () => {}),
  celebrateWeekly: vi.fn(async () => {}),
}));

type User = ReturnType<typeof userEvent.setup>;

const SYLLABUS: Syllabus = {
  mathematics: [
    { id: "ch_algebra", title: "Algebra", progress: 40 },
    { id: "ch_geometry", title: "Geometry", progress: 0 },
  ],
};

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

function seed(sessions: StudySession[] = [], syllabus?: Syllabus) {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(), sessions, ...(syllabus ? { syllabus } : {}) }),
  );
}

const stored = () => loadState().state;
const dialog = () => within(screen.getByRole("dialog"));
const rowButton = () => dialog().queryByRole("button", { name: /^Chapter \(optional\)/ });

async function openForm(user: User) {
  await user.click(screen.getByRole("button", { name: "New session" }));
  await screen.findByRole("dialog", { name: "New study session" });
}

async function fill(user: User, subject: string) {
  const form = dialog();
  await user.type(form.getByLabelText(/^Subject/), subject);
  await user.type(form.getByLabelText(/^Minutes studied/), "30");
  await user.click(form.getByRole("radio", { name: "4" }));
}

async function openRow(user: User) {
  const button = rowButton();
  if (!button) throw new Error("The chapter row is not shown.");
  await user.click(button);
}

const save = (user: User) => user.click(dialog().getByRole("button", { name: "Save session" }));
const chapterSelect = () => dialog().getByRole("combobox", { name: "Chapter" });
const slider = () => dialog().getByRole("slider", { name: "Chapter progress now" });

describe("Log a session: Chapter (optional) row", () => {
  it("is hidden before a subject is typed, then shows collapsed", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    expect(rowButton()).toBeNull();

    await user.type(dialog().getByLabelText(/^Subject/), "Mathematics");
    expect(rowButton()).toHaveAttribute("aria-expanded", "false");
    expect(dialog().queryByRole("combobox", { name: "Chapter" })).toBeNull();
    await openRow(user);
    expect(rowButton()).toHaveAttribute("aria-expanded", "true");
    expect(chapterSelect()).toBeInTheDocument();
  });

  it("matches the subject in any spelling", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await user.type(dialog().getByLabelText(/^Subject/), "  MATHEMATICS ");
    await openRow(user);
    expect(within(chapterSelect()).getByRole("option", { name: "Algebra (40%)" })).toBeInTheDocument();
  });

  it("says when the subject has no chapters, and offers the add input", async () => {
    const user = userEvent.setup();
    seed();
    await renderHistoryApp();
    await openForm(user);
    await user.type(dialog().getByLabelText(/^Subject/), "Physics");
    expect(dialog().queryByText("No chapters for this subject yet.")).toBeNull();
    await openRow(user);
    expect(dialog().getByText("No chapters for this subject yet.")).toBeInTheDocument();
    expect(dialog().getByLabelText("Add chapter")).toBeInTheDocument();
    expect(dialog().queryByRole("slider")).toBeNull();
  });

  it("adds one or several chapters through the store and picks the first new one", async () => {
    const user = userEvent.setup();
    seed();
    await renderHistoryApp();
    await openForm(user);
    await user.type(dialog().getByLabelText(/^Subject/), "Physics");
    await openRow(user);
    await user.type(dialog().getByLabelText("Add chapter"), "Optics, Waves ,  Optics");
    await user.click(dialog().getByRole("button", { name: "Add" }));

    expect(stored().syllabus?.physics?.map((chapter) => chapter.title)).toEqual(["Optics", "Waves"]);
    expect(chapterSelect()).toHaveValue(stored().syllabus!.physics![0].id);
    expect(slider()).toHaveValue("0");
    expect(dialog().getByLabelText("Add chapter")).toHaveValue("");
    // Nothing was saved as a session yet.
    expect(stored().sessions).toHaveLength(0);
  });

  it("Enter in the add input adds the chapter and does not save the session", async () => {
    const user = userEvent.setup();
    seed();
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Physics");
    await openRow(user);
    await user.type(dialog().getByLabelText("Add chapter"), "Optics{Enter}");
    expect(stored().syllabus?.physics).toHaveLength(1);
    expect(stored().sessions).toHaveLength(0);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("tells the student when a title already exists", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await user.type(dialog().getByLabelText(/^Subject/), "Mathematics");
    await openRow(user);
    await user.type(dialog().getByLabelText("Add chapter"), "algebra");
    await user.click(dialog().getByRole("button", { name: "Add" }));
    expect(dialog().getByText("Those chapters are already in the list.")).toBeInTheDocument();
    expect(stored().syllabus?.mathematics).toHaveLength(2);
  });

  it("shows the chapter's own progress on the slider and explains that it only goes up", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await user.type(dialog().getByLabelText(/^Subject/), "Mathematics");
    await openRow(user);
    expect(dialog().queryByRole("slider")).toBeNull();
    await user.selectOptions(chapterSelect(), "Algebra (40%)");
    expect(slider()).toHaveValue("40");
    expect(slider()).toHaveAttribute("min", "0");
    expect(slider()).toHaveAttribute("max", "100");
    expect(
      dialog().getByText("Progress only goes up when you save a session; edit it in Analytics to lower it."),
    ).toBeInTheDocument();
  });

  it("saving with a chapter stores its id and raises its progress", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Mathematics");
    await openRow(user);
    await user.selectOptions(chapterSelect(), "Algebra (40%)");
    fireEvent.change(slider(), { target: { value: "75" } });
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const state = stored();
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0].chapterId).toBe("ch_algebra");
    expect(state.syllabus?.mathematics?.find((chapter) => chapter.id === "ch_algebra")?.progress).toBe(75);
    expect(state.syllabus?.mathematics?.find((chapter) => chapter.id === "ch_geometry")?.progress).toBe(0);
  });

  it("saving with the slider dragged down does not lower the chapter", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Mathematics");
    await openRow(user);
    await user.selectOptions(chapterSelect(), "Algebra (40%)");
    fireEvent.change(slider(), { target: { value: "10" } });
    expect(slider()).toHaveValue("10");
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored().sessions[0].chapterId).toBe("ch_algebra");
    expect(stored().syllabus?.mathematics?.[0].progress).toBe(40);
  });

  it("a chapter just added is saved with the session at the chosen progress", async () => {
    const user = userEvent.setup();
    seed();
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Physics");
    await openRow(user);
    await user.type(dialog().getByLabelText("Add chapter"), "Optics");
    await user.click(dialog().getByRole("button", { name: "Add" }));
    fireEvent.change(slider(), { target: { value: "100" } });
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const optics = stored().syllabus!.physics![0];
    expect(optics.progress).toBe(100);
    expect(stored().sessions[0].chapterId).toBe(optics.id);
  });

  it("without a chapter the saved session is exactly the same as before chapters", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Mathematics");
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [session] = stored().sessions;
    expect(Object.keys(session).sort()).toEqual(
      ["createdAt", "date", "id", "minutes", "selfReportedConfidence", "subject", "subjectKey", "topic", "updatedAt"],
    );
    expect(stored().syllabus).toEqual(SYLLABUS);
  });

  it("opening the row and choosing 'No chapter' also saves a plain session", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Mathematics");
    await openRow(user);
    await user.selectOptions(chapterSelect(), "Algebra (40%)");
    await user.selectOptions(chapterSelect(), "No chapter");
    expect(dialog().queryByRole("slider")).toBeNull();
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect("chapterId" in stored().sessions[0]).toBe(false);
    expect(stored().syllabus).toEqual(SYLLABUS);
  });

  it("changing the subject drops the chapter choice", async () => {
    const user = userEvent.setup();
    seed([], SYLLABUS);
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Mathematics");
    await openRow(user);
    await user.selectOptions(chapterSelect(), "Algebra (40%)");
    await user.type(dialog().getByLabelText(/^Subject/), "s");
    expect(dialog().getByText("No chapters for this subject yet.")).toBeInTheDocument();
    await save(user);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect("chapterId" in stored().sessions[0]).toBe(false);
    expect(stored().syllabus).toEqual(SYLLABUS);
  });

  it("chapters never trigger a celebration; the session does, once, as before", async () => {
    const user = userEvent.setup();
    seed();
    await renderHistoryApp();
    await openForm(user);
    await fill(user, "Physics");
    await openRow(user);
    await user.type(dialog().getByLabelText("Add chapter"), "Optics, Waves");
    await user.click(dialog().getByRole("button", { name: "Add" }));
    fireEvent.change(slider(), { target: { value: "100" } });
    expect(celebrateDaily).not.toHaveBeenCalled();
    await save(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(celebrateDaily).toHaveBeenCalledTimes(1);
  });
});

describe("Edit and delete never touch chapter progress", () => {
  const linked = () =>
    makeSession({
      id: "linked",
      date: TODAY,
      subject: "Mathematics",
      minutes: 30,
      chapterId: "ch_algebra",
    });
  const syllabus: Syllabus = {
    mathematics: [
      { id: "ch_algebra", title: "Algebra", progress: 70 },
      { id: "ch_geometry", title: "Geometry", progress: 0 },
    ],
  };

  it("an edit has no chapter row and leaves the chapter as it was", async () => {
    const user = userEvent.setup();
    seed([linked()], syllabus);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: /^Edit session: Mathematics/ }));
    await screen.findByRole("dialog", { name: "Edit session" });
    expect(rowButton()).toBeNull();
    const minutes = dialog().getByLabelText(/^Minutes studied/);
    await user.clear(minutes);
    await user.type(minutes, "5");
    await user.click(dialog().getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored().sessions[0].minutes).toBe(5);
    expect(stored().sessions[0].chapterId).toBe("ch_algebra");
    expect(stored().syllabus).toEqual(syllabus);
  });

  it("deleting a session leaves the chapter progress as it was", async () => {
    const user = userEvent.setup();
    seed([linked()], syllabus);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: /^Delete session: Mathematics/ }));
    await waitFor(() => expect(stored().sessions).toHaveLength(0));
    expect(stored().syllabus).toEqual(syllabus);
  });
});

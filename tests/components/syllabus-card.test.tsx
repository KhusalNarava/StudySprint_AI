import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { SyllabusCard } from "@/components/analytics/syllabus/syllabus-card";
import { buildSubjectRows, subjectSummary } from "@/components/analytics/syllabus/syllabus-model";
import { StudyProvider } from "@/components/providers/study-provider";
import { ToastProvider } from "@/components/ui/toast";
import { STORAGE_KEY, createInitialState, loadState } from "@/lib/storage";
import { syllabusReadiness } from "@/lib/syllabus";
import type { StudySession, Syllabus } from "@/lib/types";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, fixedNow } from "./provider-test-utils";

type User = ReturnType<typeof userEvent.setup>;

// 100, 100, 100, 10, 10: three of five done, mean 64.
const MATHS: Syllabus["mathematics"] = [
  { id: "ch_1", title: "Algebra", progress: 100 },
  { id: "ch_2", title: "Geometry", progress: 100 },
  { id: "ch_3", title: "Calculus", progress: 100 },
  { id: "ch_4", title: "Statistics", progress: 10 },
  { id: "ch_5", title: "Trigonometry", progress: 10 },
];
const PHYSICS: Syllabus["physics"] = [
  { id: "ch_6", title: "Optics", progress: 0 },
  { id: "ch_7", title: "Waves", progress: 50 },
];

const sessions = (): StudySession[] => [
  makeSession({ subject: "Mathematics", date: TODAY, selfReportedConfidence: 4 }),
  makeSession({ subject: "Physics", date: "2026-12-15", selfReportedConfidence: 2 }),
  makeSession({ subject: "Chemistry", date: "2026-12-16", selfReportedConfidence: 3 }),
];

beforeEach(() => {
  window.localStorage.clear();
});

function seed(sessionList: StudySession[], syllabus?: Syllabus) {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(), sessions: sessionList, ...(syllabus ? { syllabus } : {}) }),
  );
}

async function renderCard() {
  render(
    <ToastProvider>
      <StudyProvider now={fixedNow}>
        <SyllabusCard today={TODAY} />
      </StudyProvider>
    </ToastProvider>,
  );
  await screen.findByRole("heading", { name: "Syllabus & Chapters" });
}

const stored = () => loadState().state;
const subjectButton = (name: RegExp | string) => screen.getByRole("button", { name });

async function open(user: User, name: RegExp | string) {
  await user.click(await screen.findByRole("button", { name }));
}

describe("subject rows (pure)", () => {
  it("lists subjects with chapters or sessions, by name, with the brief's summary text", () => {
    const rows = buildSubjectRows({ sessions: sessions(), syllabus: { mathematics: MATHS!, zoology: [{ id: "z", title: "Cells", progress: 0 }] } });
    expect(rows.map((row) => row.name)).toEqual(["Chemistry", "Mathematics", "Physics", "Zoology"]);
    expect(subjectSummary(rows[1])).toBe("Mathematics - 3 of 5 done, 64%");
    expect(rows[0]).toMatchObject({ total: 0, done: 0, percent: 0 });
    expect(rows[3].name).toBe("Zoology");
  });
});

describe("Syllabus & Chapters card", () => {
  it("with no subjects at all, says what to do", async () => {
    seed([]);
    await renderCard();
    expect(screen.getByText("No subjects yet")).toBeInTheDocument();
  });

  it("with sessions but no chapters, lists the subjects and lets the student add chapters", async () => {
    const user = userEvent.setup();
    seed(sessions());
    await renderCard();
    expect(screen.getByText("Add your chapters to see how much of the syllabus is done.")).toBeInTheDocument();
    expect(screen.getByText(/^No chapters yet\. Open a subject/)).toBeInTheDocument();
    await open(user, "Physics - no chapters yet");
    const group = within(screen.getByRole("group", { name: "Physics chapters" }));
    expect(group.getByText(/^No chapters for Physics yet/)).toBeInTheDocument();
    await user.type(group.getByLabelText("Add chapter"), "Optics, Waves");
    await user.click(group.getByRole("button", { name: "Add" }));

    expect(stored().syllabus?.physics?.map((chapter) => chapter.title)).toEqual(["Optics", "Waves"]);
    expect(await screen.findByRole("button", { name: "Physics - 0 of 2 done, 0%" })).toBeInTheDocument();
    expect(group.getByLabelText("Add chapter")).toHaveValue("");
  });

  it("shows the overall percent and one summary per subject", async () => {
    seed(sessions(), { mathematics: MATHS!, physics: PHYSICS! });
    await renderCard();
    // (100*3 + 10*2 + 0 + 50) / 7 = 52.9 -> 53
    expect(await screen.findByText("53% of your syllabus is done. 3 of 7 chapters are complete.")).toBeInTheDocument();
    expect(subjectButton("Mathematics - 3 of 5 done, 64%")).toHaveAttribute("aria-expanded", "false");
    expect(subjectButton("Physics - 0 of 2 done, 25%")).toBeInTheDocument();
    expect(subjectButton("Chemistry - no chapters yet")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Mathematics syllabus" });
    expect(bar).toHaveAttribute("aria-valuenow", "64");
    expect(bar).toHaveAttribute("aria-valuetext", "3 of 5 chapters done, 64%");
  });

  it("opens a checklist: a tick sets 100%, untick sets 0%", async () => {
    const user = userEvent.setup();
    seed(sessions(), { mathematics: MATHS! });
    await renderCard();
    await open(user, /^Mathematics - /);
    const group = within(screen.getByRole("group", { name: "Mathematics chapters" }));
    const stats = group.getByRole("checkbox", { name: "Statistics" });
    expect(stats).not.toBeChecked();
    await user.click(stats);
    expect(stored().syllabus?.mathematics?.find((chapter) => chapter.id === "ch_4")?.progress).toBe(100);
    expect(await screen.findByRole("button", { name: "Mathematics - 4 of 5 done, 82%" })).toBeInTheDocument();

    await user.click(group.getByRole("checkbox", { name: "Algebra" }));
    expect(stored().syllabus?.mathematics?.find((chapter) => chapter.id === "ch_1")?.progress).toBe(0);
  });

  it("the small slider sets any progress, and can lower it", async () => {
    const user = userEvent.setup();
    seed(sessions(), { mathematics: MATHS! });
    await renderCard();
    await open(user, /^Mathematics - /);
    const slider = screen.getByRole("slider", { name: "Progress for Algebra" });
    expect(slider).toHaveValue("100");
    fireEvent.change(slider, { target: { value: "40" } });
    expect(stored().syllabus?.mathematics?.[0].progress).toBe(40);
    expect(screen.getByRole("slider", { name: "Progress for Algebra" })).toHaveValue("40");
  });

  it("adds chapters, and says when a title is already there", async () => {
    const user = userEvent.setup();
    seed(sessions(), { mathematics: MATHS! });
    await renderCard();
    await open(user, /^Mathematics - /);
    const group = within(screen.getByRole("group", { name: "Mathematics chapters" }));
    await user.type(group.getByLabelText("Add chapter"), "algebra");
    await user.click(group.getByRole("button", { name: "Add" }));
    expect(group.getByText("Those chapters are already in the list.")).toBeInTheDocument();
    expect(stored().syllabus?.mathematics).toHaveLength(5);

    await user.clear(group.getByLabelText("Add chapter"));
    await user.type(group.getByLabelText("Add chapter"), "Vectors{Enter}");
    expect(stored().syllabus?.mathematics).toHaveLength(6);
    expect(stored().syllabus?.mathematics?.[5]).toMatchObject({ title: "Vectors", progress: 0 });
  });

  it("deletes a chapter only after a confirmation", async () => {
    const user = userEvent.setup();
    seed(sessions(), { mathematics: MATHS! });
    await renderCard();
    await open(user, /^Mathematics - /);
    await user.click(screen.getByRole("button", { name: "Delete chapter Statistics" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Delete this chapter?" }));
    await user.click(confirm.getByRole("button", { name: "Cancel" }));
    expect(stored().syllabus?.mathematics).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "Delete chapter Statistics" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete chapter" }));
    await waitFor(() => expect(stored().syllabus?.mathematics).toHaveLength(4));
    expect(await screen.findByRole("button", { name: "Mathematics - 3 of 4 done, 78%" })).toBeInTheDocument();
  });

  it("shows readiness only for subjects with chapters, labelled a planning estimate, with the formula in a popover", async () => {
    const user = userEvent.setup();
    const list = sessions();
    seed(list, { mathematics: MATHS!, physics: PHYSICS! });
    await renderCard();
    const expected = syllabusReadiness({ sessions: list, syllabus: { mathematics: MATHS! } }, "Mathematics", TODAY)!;
    const lines = (await screen.findAllByText("Syllabus readiness")).map((node) => node.parentElement!);
    expect(lines).toHaveLength(2);
    expect(within(lines[0]).getByText(String(expected.score))).toBeInTheDocument();
    expect(within(lines[0]).getByText("planning estimate")).toBeInTheDocument();

    await user.click(within(lines[0]).getByRole("button", { name: /^How the syllabus readiness of Mathematics/ }));
    expect(screen.getByText(/50% syllabus progress, 30% average confidence and 20% revision freshness/)).toBeInTheDocument();
  });

  it("tags the weakest subject next to its readiness and never removes the reading", async () => {
    seed(sessions(), { mathematics: MATHS!, physics: PHYSICS! });
    await renderCard();
    // Physics has the lowest confidence (2 of 5) among subjects with sessions in the window.
    const tags = await screen.findAllByText("Weakest subject");
    expect(tags).toHaveLength(1);
    const line = tags[0].parentElement!;
    expect(within(line).getByRole("button", { name: /Physics/ })).toBeInTheDocument();
  });

  it("only reading the card changes nothing in storage", async () => {
    seed(sessions());
    const before = window.localStorage.getItem(STORAGE_KEY);
    await renderCard();
    await screen.findByText(/^No chapters yet\. Open a subject/);
    expect("syllabus" in stored()).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);
  });
});

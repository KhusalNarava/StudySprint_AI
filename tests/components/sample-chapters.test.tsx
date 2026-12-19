// Sample data carries chapters (sample_ch_...), and Remove sample data takes them away again.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { loadState } from "@/lib/storage";
import { makeSession } from "../helpers";
import "./_cleanup";
import { fixedNow, renderHistoryApp, seedSessions } from "./provider-test-utils";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

function storedSyllabus() {
  return loadState(undefined, fixedNow()).state.syllabus ?? {};
}

function storedChapterIds(): string[] {
  return Object.values(storedSyllabus()).flatMap((chapters) => chapters.map((chapter) => chapter.id));
}

describe("Sample data and chapters", () => {
  it("Load sample data adds 3 or 4 sample_ch_ chapters per subject, and Remove sample data removes them", async () => {
    const user = userEvent.setup();
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    await screen.findByText("Sample data loaded");

    // Saving runs just after the screen updates.
    await waitFor(() => expect(storedChapterIds().length).toBeGreaterThan(0));
    const syllabus = storedSyllabus();
    expect(Object.keys(syllabus).length).toBeGreaterThanOrEqual(5);
    for (const chapters of Object.values(syllabus)) {
      expect(chapters.length).toBeGreaterThanOrEqual(3);
      expect(chapters.length).toBeLessThanOrEqual(4);
      for (const chapter of chapters) expect(chapter.id.startsWith("sample_ch_")).toBe(true);
    }

    await user.click(screen.getByRole("button", { name: "Remove sample data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Remove sample data?" }));
    await user.click(confirm.getByRole("button", { name: "Remove sample data" }));
    await screen.findByRole("button", { name: "Load sample data" });
    await waitFor(() => expect(storedChapterIds().filter((id) => id.startsWith("sample_ch_"))).toEqual([]));
  });

  it("loading next to the student's own sessions (after the confirmation) also adds the chapters", async () => {
    const user = userEvent.setup();
    seedSessions([makeSession({ id: "mine", subject: "Biology", date: "2026-12-15" })]);
    await renderHistoryApp();
    await user.click(screen.getByRole("button", { name: "Load sample data" }));
    const confirm = within(await screen.findByRole("alertdialog", { name: "Add sample data?" }));
    await user.click(confirm.getByRole("button", { name: "Add sample data" }));
    await screen.findByText("Sample data loaded");
    await waitFor(() => expect(storedChapterIds().some((id) => id.startsWith("sample_ch_"))).toBe(true));
  });
});

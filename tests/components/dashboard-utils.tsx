import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect } from "vitest";
import { StudyApp } from "@/components/providers/study-app";
import { addLocalDays } from "@/lib/date";
import { STORAGE_KEY, createInitialState, loadState } from "@/lib/storage";
import type { ExamProfile, StudySession, StudySprintState } from "@/lib/types";
import { TODAY, fixedNow } from "./provider-test-utils";

export { TODAY, fixedNow };
export type User = ReturnType<typeof userEvent.setup>;

/** A local date key that many days before the fixed "today" (negative: after it). */
export function daysAgo(days: number): string {
  return addLocalDays(TODAY, -days);
}

/** Puts a saved state into this test's localStorage before the app starts. */
export function seed(overrides: {
  sessions?: StudySession[];
  weeklyGoalMinutes?: number;
  examProfile?: Partial<ExamProfile>;
}): void {
  const base = createInitialState();
  const state: StudySprintState = {
    ...base,
    sessions: overrides.sessions ?? [],
    weeklyGoalMinutes: overrides.weeklyGoalMinutes ?? base.weeklyGoalMinutes,
    examProfile: { ...base.examProfile, ...overrides.examProfile },
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function storedState(): StudySprintState {
  return loadState().state;
}

/** Renders the whole app on the Study workspace with a fixed clock and waits for saved data. */
export async function renderWorkspace(now: () => Date = fixedNow) {
  window.location.hash = "#workspace";
  const view = render(<StudyApp now={now} />);
  await screen.findByRole("heading", { level: 1, name: "Study workspace" });
  await waitFor(() => expect(screen.queryByText("Loading your study workspace")).not.toBeInTheDocument());
  return view;
}

export function dialog() {
  return within(screen.getByRole("dialog"));
}

export interface EntryInput {
  subject?: string;
  minutes?: string;
  confidence?: number;
  date?: string;
}

/** Fills and saves the Add study entry dialog that is already open. */
export async function fillAndSaveEntry(user: User, input: EntryInput) {
  const form = dialog();
  if (input.date !== undefined) fireEvent.change(form.getByLabelText(/^Date/), { target: { value: input.date } });
  if (input.subject !== undefined) await user.type(form.getByLabelText(/^Subject/), input.subject);
  if (input.minutes !== undefined) await user.type(form.getByLabelText(/^Minutes studied/), input.minutes);
  if (input.confidence !== undefined) await user.click(form.getByRole("radio", { name: String(input.confidence) }));
  await user.click(form.getByRole("button", { name: "Save session" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

/** The rows of the "view as table" data alternative for the chart, as [subject, time]. */
export function chartTableRows(): string[][] {
  const table = screen.getByRole("table", { name: "Study time per subject, last 7 days" });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => [
      within(row).getByRole("rowheader").textContent ?? "",
      within(row).getAllByRole("cell")[0]?.textContent ?? "",
    ]);
}

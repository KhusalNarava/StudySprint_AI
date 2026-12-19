import { render, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import { StudyApp } from "@/components/providers/study-app";
import { addLocalDays } from "@/lib/date";
import { STORAGE_KEY, createInitialState, loadState } from "@/lib/storage";
import type { Confidence, StudySession, StudySprintState } from "@/lib/types";
import { makeSession } from "../helpers";
import { TODAY, fixedNow, setScreenWidth } from "./provider-test-utils";

export { TODAY, fixedNow, setScreenWidth };

/** A saved session `daysAgo` days before the fixed "today" (18 Dec 2026). */
export function logged(
  subject: string,
  daysAgo: number,
  minutes: number,
  confidence: Confidence,
  extra: Partial<StudySession> = {},
): StudySession {
  return makeSession({
    subject,
    date: addLocalDays(TODAY, -daysAgo),
    minutes,
    selfReportedConfidence: confidence,
    ...extra,
  });
}

/** Puts a saved state into this test's localStorage before the app starts. */
export function seedState(
  sessions: StudySession[],
  overrides: { weeklyGoalMinutes?: number; analyticsWindowDays?: number } = {},
): void {
  const base = createInitialState();
  const state: StudySprintState = {
    ...base,
    sessions,
    weeklyGoalMinutes: overrides.weeklyGoalMinutes ?? base.weeklyGoalMinutes,
    preferences: {
      ...base.preferences,
      analyticsWindowDays: overrides.analyticsWindowDays ?? base.preferences.analyticsWindowDays,
    },
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function storedState(): StudySprintState {
  return loadState().state;
}

/** Renders the whole app on the Analytics view with the fixed clock and waits for saved data. */
export async function renderAnalytics(hash = "#analytics") {
  window.location.hash = hash;
  const view = render(<StudyApp now={fixedNow} />);
  await screen.findByRole("heading", { level: 1, name: "Analytics" });
  await waitFor(() => expect(screen.queryByText("Loading your analytics")).not.toBeInTheDocument());
  return view;
}

/** The value shown for one summary label ("Time studied", "Sessions", "Subjects"). */
export function summaryValue(label: string): string {
  const term = screen.getByText(label, { selector: "dt" });
  return term.parentElement?.querySelector("dd")?.textContent ?? "";
}

/** The page section with this heading, as a region. */
export function section(name: string) {
  return within(screen.getByRole("region", { name }));
}

/** Every subject name shown in the matrix table, in table order. */
export function matrixTableSubjects(): string[] {
  const table = screen.getByRole("table", { name: /Time studied, average confidence and group/ });
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("rowheader").textContent ?? "");
}

/** The matrix table row for one subject. */
export function matrixRow(subject: string) {
  const table = screen.getByRole("table", { name: /Time studied, average confidence and group/ });
  const row = within(table)
    .getAllByRole("row")
    .find((candidate) => within(candidate).queryByRole("rowheader", { name: subject }));
  if (!row) throw new Error(`No matrix row for ${subject}`);
  return within(row);
}

/** The text of the data cells (time, sessions, average, group and reason, link) of one matrix row. */
export function matrixCells(subject: string): string[] {
  const table = screen.getByRole("table", { name: /Time studied, average confidence and group/ });
  const row = within(table)
    .getAllByRole("row")
    .find((candidate) => within(candidate).queryByRole("rowheader", { name: subject }));
  if (!row) throw new Error(`No matrix row for ${subject}`);
  return within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent ?? "");
}

/** Picks a reporting window pill ("7D", "14D", "30D", "90D") by its number of days. */
export async function chooseWindow(user: UserEvent, days: number): Promise<void> {
  await user.click(screen.getByRole("radio", { name: `${days}D` }));
}

/** Opens the "?" popover of one section, so the text that explains it is on the page. */
export async function openInfo(user: UserEvent, name: string): Promise<void> {
  await user.click(section(name).getByRole("button", { name: /^How / }));
}

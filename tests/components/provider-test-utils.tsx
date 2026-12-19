import { render, screen } from "@testing-library/react";
import { StudyApp } from "@/components/providers/study-app";
import { STORAGE_KEY, createInitialState, loadState } from "@/lib/storage";
import type { StudySession } from "@/lib/types";

/** The fixed "today" for these tests: 18 December 2026, local time. */
export const TODAY = "2026-12-18";
export const fixedNow = () => new Date(2026, 11, 18, 12, 0, 0);

/** Puts saved data into this test's localStorage before the app starts. */
export function seedSessions(sessions: StudySession[]): void {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(), sessions }),
  );
}

export function storedSessions(): StudySession[] {
  return loadState().state.sessions;
}

/** Renders the real app on the History view with a fixed clock, and waits for saved data to load. */
export async function renderHistoryApp(now: () => Date = fixedNow) {
  window.location.hash = "#history";
  const view = render(<StudyApp now={now} />);
  await screen.findByRole("heading", { level: 1, name: "History" });
  await screen.findByText(/Showing \d+ of \d+ sessions?|No sessions yet/);
  return view;
}

/** Pretends the screen is phone-sized (below 768px) or wide. Restore with the returned function. */
export function setScreenWidth(wide: boolean): () => void {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: wide,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

/** The session rows of History, top to bottom (the date headers are not included). */
export function historyRows(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("li[data-history-row]"));
}
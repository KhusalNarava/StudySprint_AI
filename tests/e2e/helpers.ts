import { expect, test as base, type Locator, type Page } from "@playwright/test";

/** "Now" for every test: Friday 18 Dec 2026, 10:00 in Asia/Calcutta (set in playwright.config.ts). */
export const FIXED_TIME = new Date("2026-12-18T10:00:00+05:30");
export const TODAY = "2026-12-18";

/** Local date key for N days before the fixed today. */
export function daysAgo(n: number): string {
  const d = new Date(Date.UTC(2026, 11, 18 - n));
  return d.toISOString().slice(0, 10);
}
export function daysAhead(n: number): string {
  return daysAgo(-n);
}

/**
 * Same as Playwright's `test`, plus a guard: any console error or warning, page error or
 * failed same-origin request during a test fails it (TESTER checklist: no console errors).
 */
export const test = base.extend<{ guard: void }>({
  guard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error" || m.type() === "warning") problems.push(`console.${m.type()}: ${m.text()}`);
      });
      page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
      page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
      page.on("response", (r) => {
        if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`);
      });
      await use();
      expect(problems, "console / network problems").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Opens the app with the clock fixed, and waits until saved data has loaded (skeleton gone). */
export async function openApp(page: Page, hash = ""): Promise<void> {
  await page.clock.install({ time: FIXED_TIME });
  await page.goto(`/${hash}`);
  await waitReady(page);
}

/** On a phone the History filters are folded until opened or a filter is active. */
export async function showHistoryFilters(page: Page): Promise<void> {
  const subject = page.getByRole("combobox", { name: "Subject" });
  const toggle = page.getByRole("button", { name: /^Filters \(/ });
  // Wait until the view has drawn one or the other; isVisible() alone does not wait.
  await expect(subject.or(toggle).first()).toBeVisible();
  if (await subject.isVisible()) return;
  await toggle.click();
  await expect(subject).toBeVisible();
}

export async function waitReady(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/^Loading (your|the)/)).toHaveCount(0);
}

export async function gotoView(page: Page, view: "workspace" | "history" | "analytics" | "coach" | "timer"): Promise<void> {
  const label = { workspace: "Workspace", history: "History", analytics: "Analytics", coach: "Coach", timer: "Focus Timer" }[view];
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label }).click();
  await expect(page).toHaveURL(new RegExp(`#${view}$`));
  await waitReady(page);
}

export interface EntryInput {
  date?: string;
  subject: string;
  topic?: string;
  minutes: number | string;
  confidence?: number;
}

export function entryDialog(page: Page): Locator {
  return page.getByRole("dialog", { name: /^(New study session|Edit session)$/ });
}

export async function fillEntry(page: Page, e: EntryInput): Promise<void> {
  const dlg = entryDialog(page);
  if (e.date !== undefined) await dlg.getByRole("textbox", { name: /^Date/ }).fill(e.date);
  await dlg.getByRole("combobox", { name: /^Subject/ }).fill(e.subject);
  if (e.topic !== undefined) await dlg.getByRole("textbox", { name: /^Topic/ }).fill(e.topic);
  await dlg.getByRole("textbox", { name: /^Minutes studied/ }).fill(String(e.minutes));
  if (e.confidence !== undefined) {
    await dlg.getByRole("radiogroup").locator("label").filter({ hasText: new RegExp(`^${e.confidence}$`) }).click();
  }
}

export async function openAddDialog(page: Page): Promise<void> {
  await page.getByRole("banner").getByRole("button", { name: "New session" }).click();
  await expect(entryDialog(page)).toBeVisible();
}

/**
 * The toasts in the Notifications region whose text contains `text`. It looks at the toast items
 * themselves, never at bare text: Radix also writes each title into a visually hidden live region
 * (0 by 0), and a bare getByText(...).first() can land on that or on a toast that is fading out.
 * On a phone only the newest toast is drawn, so callers count items instead of asking for "visible".
 */
export function toasts(page: Page, text: string | RegExp): Locator {
  return page.getByRole("region", { name: /Notifications/ }).locator("li").filter({ hasText: text });
}

/** Adds one entry through the real form and waits until its "Session logged" toast has been added. */
export async function addEntry(page: Page, e: EntryInput & { confidence: number }): Promise<void> {
  const saved = toasts(page, "Session logged");
  const before = await saved.count();
  await openAddDialog(page);
  await fillEntry(page, e);
  await entryDialog(page).getByRole("button", { name: "Save session" }).click();
  await expect(entryDialog(page)).toBeHidden();
  await expect.poll(() => saved.count(), { message: "a new Session logged toast" }).toBeGreaterThan(before);
}

export async function loadSample(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Load sample data" }).first().click();
  await expect(page.getByText("Sample data is loaded (fictional)").first()).toBeVisible();
}

/** The rows of History: a table from 768px, stacked list below. */
export function historyRows(page: Page): Locator {
  // One list at every width. The date group headers are list items too (aria-hidden), so count only the session rows.
  return page.getByRole("list", { name: "Study sessions, newest first" }).locator("> li[data-history-row]");
}

export function region(page: Page, name: string | RegExp): Locator {
  return page.getByRole("region", { name, exact: typeof name === "string" });
}

export const isMobile = (page: Page): boolean => (page.viewportSize()?.width ?? 0) < 768;

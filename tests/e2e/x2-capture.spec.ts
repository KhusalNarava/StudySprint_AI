// Pictures of every screen and state of redesign pass 2, at 375 px (project "mobile") and 1440 px
// ("desktop"), dark and light. Runs only when E2E_SHOTS_DIR is set (it writes outside the repo):
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test x2-capture
// Files are named {375|1440}-{dark|light}-NN-name.png. Under reduced motion every entrance has finished,
// so nothing is caught half way. The shared guard still fails a test on any console error or warning.
import path from "node:path";
import type { Page } from "@playwright/test";
import { addEntry, entryDialog, expect, fillEntry, gotoView, loadSample, openAddDialog, openApp, region, showHistoryFilters, test, toasts } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");
const SETTLE_MS = 400;

for (const scheme of ["dark", "light"] as const) {
  test.describe(`x2 ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    async function shot(page: Page, name: string, fullPage = true): Promise<void> {
      await page.waitForTimeout(SETTLE_MS);
      const width = test.info().project.name === "mobile" ? "375" : "1440";
      await page.screenshot({ path: path.join(DIR!, `${width}-${scheme}-${name}.png`), fullPage });
    }

    test("workspace: empty, filled, goal complete, weekly banner", async ({ page }) => {
      await openApp(page);
      await shot(page, "01-workspace-empty");
      await loadSample(page);
      await shot(page, "02-workspace-filled");
    });

    test("workspace: today complete", async ({ page }) => {
      await openApp(page);
      await addEntry(page, { subject: "Physics", topic: "Waves", minutes: 30, confidence: 4 });
      await expect(region(page, "Today")).toContainText("Today's goal complete");
      await expect(page.locator('canvas[data-confetti="true"]')).toHaveCount(0, { timeout: 10_000 });
      await shot(page, "03-workspace-today-complete");
    });

    test("workspace: weekly goal banner", async ({ page }) => {
      await openApp(page);
      await addEntry(page, { subject: "Mathematics", topic: "Integration", minutes: 700, confidence: 4 });
      await expect(page.getByText("Weekly goal hit")).toBeVisible();
      await shot(page, "04-workspace-weekly-banner", false);
    });

    test("history: empty, filled, no results, undo toast", async ({ page }) => {
      await openApp(page, "#history");
      await shot(page, "05-history-empty");
      await loadSample(page);
      await showHistoryFilters(page);
      await shot(page, "06-history-filled");
      await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("zzz");
      await expect(page.getByRole("heading", { name: "No sessions match these filters" })).toBeVisible();
      await shot(page, "07-history-no-results");
      await page.getByRole("button", { name: "Reset filters" }).click();
      await page.getByRole("button", { name: /^Delete session: Mathematics/ }).first().click();
      await expect(toasts(page, "Deleted: Mathematics").first()).toBeVisible();
      await shot(page, "08-history-undo-toast", false);
    });

    test("analytics: empty, sample, syllabus card open", async ({ page }) => {
      await openApp(page, "#analytics");
      await expect(page.getByRole("heading", { name: "No sessions to analyse yet" })).toBeVisible();
      await shot(page, "09-analytics-empty");
      await loadSample(page);
      await gotoView(page, "analytics");
      await expect(page.getByRole("region", { name: "Takeaways" })).toBeVisible();
      await expect(page.locator("svg text", { hasText: /^(0|1)$/ }).first()).toBeVisible();
      await shot(page, "10-analytics-sample");
      const syllabus = region(page, "Syllabus & Chapters");
      const row = syllabus.getByRole("button", { name: /^Mathematics - / });
      await row.click();
      await expect(row).toHaveAttribute("aria-expanded", "true");
      await row.scrollIntoViewIfNeeded();
      await shot(page, "12-analytics-syllabus-open", false);
    });

    test("analytics: sparse", async ({ page }) => {
      await openApp(page);
      await addEntry(page, { subject: "Mathematics", minutes: 30, confidence: 3 });
      await gotoView(page, "analytics");
      await expect(page.getByRole("region", { name: "Effort vs. confidence" })).toBeVisible();
      await shot(page, "11-analytics-sparse");
    });

    test("timer: idle, running, finished", async ({ page }) => {
      await openApp(page, "#timer");
      await shot(page, "13-timer-idle");
      await page.getByRole("button", { name: "Start" }).click();
      await page.clock.fastForward(7 * 60_000 + 5_000);
      await expect(page.getByText("07:05", { exact: true })).toBeVisible();
      await shot(page, "14-timer-running");
      await page.clock.fastForward(18 * 60_000);
      await expect(page.getByText("Finished", { exact: true })).toBeVisible();
      await shot(page, "15-timer-finished");
    });

    test("coach: empty, plan built", async ({ page }) => {
      await openApp(page, "#coach");
      await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
      await shot(page, "16-coach-empty");
      await page.getByRole("button", { name: "Load sample data" }).click();
      const plan = page.getByRole("region", { name: "This week's plan" });
      await plan.getByRole("button", { name: "Build my plan" }).click();
      await expect(plan.getByText("Local guidance (no AI key)")).toBeVisible();
      await shot(page, "17-coach-plan");
    });

    test("log a session dialog: empty, errors, chapter row open", async ({ page }) => {
      await openApp(page);
      await loadSample(page);
      await openAddDialog(page);
      await shot(page, "18-dialog-empty", false);
      await entryDialog(page).getByRole("button", { name: "Save session" }).click();
      await expect(entryDialog(page).getByText("Enter a subject.")).toBeVisible();
      await shot(page, "19-dialog-errors", false);
      await fillEntry(page, { subject: "Mathematics", minutes: 25, confidence: 4 });
      const row = entryDialog(page).getByRole("button", { name: /^Chapter \(optional\)/ });
      await row.click();
      // Pick the first sample chapter so the progress slider shows too.
      await entryDialog(page).getByRole("combobox", { name: "Chapter", exact: true }).selectOption({ index: 1 });
      await expect(entryDialog(page).getByRole("slider", { name: "Chapter progress now" })).toBeVisible();
      await row.scrollIntoViewIfNeeded();
      await shot(page, "20-dialog-chapter-open", false);
    });

    test("confirm dialogs", async ({ page }) => {
      await openApp(page, "#history");
      await loadSample(page);
      await page.getByRole("button", { name: "Clear all data" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shot(page, "21-confirm-clear-all", false);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await page.getByRole("button", { name: "Remove sample data" }).first().click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shot(page, "22-confirm-remove-sample", false);
    });
  });
}

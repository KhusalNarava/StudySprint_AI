// Screenshots for the design review. Runs only when E2E_SHOTS_DIR is set (it writes outside the repo):
//   E2E_SHOTS_DIR=C:\path\to\shots npm run test:e2e -- design-capture
// Nothing is asserted except that each screen can be reached; the pictures are judged by a person.
import path from "node:path";
import type { Page } from "@playwright/test";
import { addEntry, entryDialog, expect, gotoView, loadSample, openApp, showHistoryFilters, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

for (const scheme of ["light", "dark"] as const) {
  test.describe(scheme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    function shot(page: Page, name: string, fullPage = true) {
      const project = test.info().project.name;
      return page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`), fullPage });
    }

    test("empty states", async ({ page }) => {
      await openApp(page);
      await shot(page, "01-workspace-empty");
      await gotoView(page, "history");
      await shot(page, "02-history-empty");
      await gotoView(page, "analytics");
      await shot(page, "03-analytics-empty");
      await gotoView(page, "timer");
      await shot(page, "04-timer-idle");
    });

    test("add dialog, validation error, destructive confirm", async ({ page }) => {
      await openApp(page);
      await page.getByRole("banner").getByRole("button", { name: "Log a session" }).click();
      await expect(entryDialog(page)).toBeVisible();
      await shot(page, "05-add-dialog", false);
      await entryDialog(page).getByRole("button", { name: "Save session" }).click();
      await expect(entryDialog(page).getByText("Enter a subject.")).toBeVisible();
      await shot(page, "06-add-dialog-errors", false);
      await page.keyboard.press("Escape");
      await gotoView(page, "history");
      await loadSample(page);
      await page.getByRole("button", { name: "Clear all data" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shot(page, "07-confirm-clear-all", false);
      await page.keyboard.press("Escape");
    });

    test("populated views", async ({ page }) => {
      await openApp(page);
      await loadSample(page);
      await shot(page, "10-workspace-sample");
      await gotoView(page, "history");
      await showHistoryFilters(page);
      await shot(page, "11-history-sample");
      await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("zzz");
      await expect(page.getByRole("heading", { name: "No sessions match these filters" })).toBeVisible();
      await shot(page, "12-history-no-results");
      await page.getByRole("button", { name: "Reset filters" }).click();
      await page.getByRole("button", { name: /^Delete session: Mathematics/ }).first().click();
      await expect(page.getByText("Deleted: Mathematics")).toBeVisible();
      await shot(page, "13-history-undo-toast", false);
      await gotoView(page, "analytics");
      await shot(page, "14-analytics-sample");
      await gotoView(page, "timer");
      await page.getByRole("button", { name: "Start" }).click();
      await page.clock.fastForward(7 * 60_000 + 5_000);
      await expect(page.getByText("07:05", { exact: true })).toBeVisible();
      await shot(page, "15-timer-running");
    });

    test("sparse data and a real-looking entry set", async ({ page }) => {
      await openApp(page);
      await addEntry(page, { subject: "Mathematics", topic: "Limits", minutes: 45, confidence: 3 });
      await shot(page, "20-workspace-one-entry");
      await gotoView(page, "analytics");
      await shot(page, "21-analytics-sparse");
    });
  });
}

// Pictures of the Analytics screen (design pass 2, S-A): sample data, empty and sparse, dark and light,
// on both projects (375 and 1440), under reduced motion so every entrance has finished.
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_BASE_URL=http://127.0.0.1:3100 npm run test:e2e -- sa-capture
import path from "node:path";
import { addEntry, expect, gotoView, loadSample, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");
const SETTLE_MS = 1500;

for (const scheme of ["dark", "light"] as const) {
  test.describe(`sa ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      // Not reduced motion here: framer-motion logs a dev-server warning for it, which the shared guard fails.
      // The shots wait for the entrances to finish instead (SETTLE_MS).
      await page.emulateMedia({ colorScheme: scheme });
    });

    test("analytics: sample data, popover, empty and sparse", async ({ page }) => {
      const project = test.info().project.name;
      const shot = async (name: string, fullPage = true) => {
        await page.waitForTimeout(SETTLE_MS);
        await page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`), fullPage });
      };

      await openApp(page, "#analytics");
      await expect(page.getByRole("heading", { name: "No sessions to analyse yet" })).toBeVisible();
      await shot("sa-01-empty");

      await loadSample(page);
      await gotoView(page, "analytics");
      await expect(page.getByRole("region", { name: "Takeaways" })).toBeVisible();
      await expect(page.locator("svg text", { hasText: /^(0|1)$/ }).first()).toBeVisible();
      await shot("sa-02-sample-full");

      await page.getByRole("region", { name: "Effort vs. confidence" }).getByRole("button", { name: "How the groups are decided" }).click();
      await expect(page.getByRole("note")).toBeVisible();
      await shot("sa-03-popover", false);
      await page.keyboard.press("Escape");

      await page.getByRole("radiogroup", { name: "Change window" }).getByText("7D").click();
      await expect(page.getByText(/^Last 7 days: /).first()).toBeVisible();
      await shot("sa-04-window-7d", false);
    });

    test("analytics: sparse data", async ({ page }) => {
      const project = test.info().project.name;
      await openApp(page);
      await addEntry(page, { subject: "Mathematics", minutes: 30, confidence: 3 });
      await gotoView(page, "analytics");
      await expect(page.getByRole("region", { name: "Effort vs. confidence" })).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-sa-05-sparse.png`), fullPage: true });
    });
  });
}

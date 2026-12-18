// Viewport-sized pictures of the Log a session dialog and the filled workspace (gate fix round 1, F3A).
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_BASE_URL=http://127.0.0.1:3100 npm run test:e2e -- f3-capture
// Asserts one thing: after the dialog body is scrolled to its end, the footer never covers Confidence.
import path from "node:path";
import { entryDialog, expect, loadSample, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

for (const scheme of ["light", "dark"] as const) {
  test.describe(`f3 ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    test("dialog empty and with errors keeps Confidence clear of the footer", async ({ page }) => {
      const project = test.info().project.name;
      const shot = (name: string, fullPage = false) =>
        page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`), fullPage });
      await openApp(page);
      await page.getByRole("banner").getByRole("button", { name: "Log a session" }).click();
      const dlg = entryDialog(page);
      await expect(dlg).toBeVisible();
      await shot("05-dialog-empty");

      const clear = async () => {
        await dlg.getByRole("radiogroup").scrollIntoViewIfNeeded();
        const group = await dlg.getByRole("radiogroup").boundingBox();
        const footer = await dlg.getByRole("button", { name: "Save entry" }).locator("xpath=..").boundingBox();
        expect(group!.y + group!.height).toBeLessThanOrEqual(footer!.y + 1);
      };
      await clear();
      await shot("05b-dialog-empty-scrolled");

      await dlg.getByRole("button", { name: "Save entry" }).click();
      await expect(dlg.getByText("Enter a subject.")).toBeVisible();
      await shot("06-dialog-errors");
      await clear();
      await shot("06b-dialog-errors-scrolled");
    });

    test("filled workspace", async ({ page }) => {
      const project = test.info().project.name;
      await openApp(page);
      await loadSample(page);
      await page.getByRole("button", { name: "Dismiss" }).first().click({ trial: true }).catch(() => undefined);
      await page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-10-workspace.png`), fullPage: project === "desktop" });
    });
  });
}
// Pictures for gate fix round 1 (F5): the Log dialog with a toast showing, the phone tab bar, History with sample data.
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test f5-capture
import path from "node:path";
import { entryDialog, expect, gotoView, loadSample, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

for (const scheme of ["light", "dark"] as const) {
  test.describe(`f5 ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    test("log dialog with a toast showing, then the tab bar", async ({ page }) => {
      const project = test.info().project.name;
      const shot = (name: string) => page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`) });
      await openApp(page);
      await loadSample(page);
      await shot("f5-01-toast-workspace");
      await page.getByRole("banner").getByRole("button", { name: "Log a session" }).click();
      const dlg = entryDialog(page);
      await expect(dlg).toBeVisible();
      await dlg.getByRole("radiogroup").scrollIntoViewIfNeeded();
      await shot("f5-02-dialog-with-toast");
      await page.keyboard.press("Escape");
      await expect(dlg).toBeHidden();
      await gotoView(page, "history");
      await shot("f5-03-history-sample");
    });
  });
}
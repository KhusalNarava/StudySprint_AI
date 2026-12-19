// Viewport pictures of design system 2 (design pass 2): the shell, a card, a dialog, a toast,
// the segmented control and the empty state, in dark and light, on both projects (375 and 1440).
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_BASE_URL=http://127.0.0.1:3100 npm run test:e2e -- dp2-capture
// The specimen page /design holds the parts no screen uses yet (segmented control, checkbox, ring).
import path from "node:path";
import { expect, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

for (const scheme of ["dark", "light"] as const) {
  test.describe(`dp2 ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    test("shell, empty state and dialog", async ({ page }) => {
      const project = test.info().project.name;
      const shot = (name: string) => page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`) });
      await openApp(page);
      await shot("01-shell-empty-state");
      await page.getByRole("banner").getByRole("button", { name: "Log a session" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await shot("02-dialog");
    });

    test("specimen: cards, segmented control, toast, confirm dialog", async ({ page }) => {
      const project = test.info().project.name;
      const shot = (name: string) => page.screenshot({ path: path.join(DIR!, `${project}-${scheme}-${name}.png`) });
      await page.goto("/design");
      await expect(page.getByRole("heading", { level: 1, name: "Design system" })).toBeVisible();
      await shot("03-cards");
      const window = page.getByRole("radiogroup", { name: "Window" });
      await window.scrollIntoViewIfNeeded();
      await window.getByText("90D").click();
      await page.keyboard.press("ArrowLeft");
      await shot("04-segmented-control-focus");
      await page.getByRole("button", { name: "Show a toast" }).click();
      await expect(page.getByRole("button", { name: "Dismiss notification" })).toBeVisible();
      await shot("05-toast");
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await shot("06-confirm-dialog");
      await page.keyboard.press("Escape");
      const empty = page.getByRole("heading", { name: "No sessions yet" });
      await empty.scrollIntoViewIfNeeded();
      await shot("07-empty-state-card");
    });
  });
}

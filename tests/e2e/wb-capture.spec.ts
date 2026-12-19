// Pictures for fix pass W-B. E2E_SHOTS_DIR=... E2E_BASE_URL=... npx playwright test wb-capture
import path from "node:path";
import { expect, gotoView, loadSample, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

test("workspace, history, modal", async ({ page }) => {
  const project = test.info().project.name;
  const shot = (name: string, full = false) => page.screenshot({ path: path.join(DIR!, `${project}-${name}.png`), fullPage: full });
  await page.emulateMedia({ colorScheme: "dark" });
  await openApp(page);
  await loadSample(page);
  await shot("workspace");
  await page.mouse.wheel(0, 500);
  await shot("workspace-scrolled-header");
  await gotoView(page, "history");
  await shot("history-top");
  const edit = page.getByRole("button", { name: /^Edit session/ }).first();
  await expect(edit).toBeVisible();
  const box = await edit.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(43);
  expect(box!.height).toBeGreaterThanOrEqual(43);
  await page.getByRole("button", { name: "New session" }).first().click();
  const dlg = page.getByRole("dialog", { name: "New study session" });
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: /save/i }).click();
  await shot("modal-invalid");
  await page.keyboard.press("Escape");
  await page.mouse.wheel(0, 3000);
  await shot("history-bottom");
});
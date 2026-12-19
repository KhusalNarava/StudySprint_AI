// Two things that must never overlap:
//  1. Desktop: the toast column (top right) and the page controls, with two toasts stacked.
//  2. Phone: the confidence captions in the Log a session dialog and the dialog footer, on first paint with errors showing.
import type { Page } from "@playwright/test";
import { addEntry, entryDialog, expect, gotoView, loadSample, openApp, openAddDialog, test } from "./helpers";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/** Opens two toasts at once: sample data loaded, then one saved entry. */
async function twoToasts(page: Page): Promise<void> {
  await loadSample(page);
  await addEntry(page, { subject: "Mathematics", topic: "Limits", minutes: 30, confidence: 4 });
  await expect(page.getByRole("button", { name: "Dismiss notification" })).toHaveCount(2);
}

/** Every control in the page content that sits under the toast column. */
async function controlsUnderToasts(page: Page): Promise<string[]> {
  const column = await page.getByRole("region", { name: /Notifications/ }).locator("ol").boundingBox();
  expect(column, "toast column is drawn").not.toBeNull();
  expect(column!.height, "two toasts are stacked").toBeGreaterThan(100);
  const found: string[] = [];
  const controls = page.locator("main").locator('button, a[href], input:not([type=hidden]), select, [role="combobox"], summary');
  for (let i = 0, n = await controls.count(); i < n; i++) {
    const control = controls.nth(i);
    if (!(await control.isVisible())) continue;
    const box = await control.boundingBox();
    if (box && overlaps(box, column!)) found.push((await control.innerText().catch(() => "")).trim().slice(0, 40) || (await control.getAttribute("aria-label")) || "control");
  }
  return found;
}

test.describe("toast column", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 1024, "the toast column is a desktop layout");

  test("covers no control on Workspace, History or Analytics with two toasts stacked", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
    await twoToasts(page);
    expect(await controlsUnderToasts(page), "Workspace").toEqual([]);

    await gotoView(page, "history");
    expect(await controlsUnderToasts(page), "History").toEqual([]);

    await gotoView(page, "analytics");
    expect(await controlsUnderToasts(page), "Analytics").toEqual([]);
  });
});

test.describe("log dialog on a phone", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 768, "phone only");

  test("confidence captions clear the footer on first paint with errors showing", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
    await openAddDialog(page);
    const dlg = entryDialog(page);
    await dlg.getByRole("button", { name: "Save session" }).click();
    await expect(dlg.getByText("Enter a subject.")).toBeVisible();
    await page.waitForTimeout(300); // let the focus move and any scroll settle
    const scrolled = await dlg.getByRole("radiogroup").evaluate((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollTop > 0) return p.scrollTop;
      return 0;
    });
    expect(scrolled, "the dialog body has not been scrolled").toBe(0);
    const captions = await dlg.getByText("5 = high").boundingBox();
    const footer = await dlg.getByRole("button", { name: "Save session" }).locator("xpath=..").boundingBox();
    expect(captions, "captions drawn").not.toBeNull();
    console.log(`captions bottom ${Math.round(captions!.y + captions!.height)}, footer top ${Math.round(footer!.y)}`);
    expect(captions!.y + captions!.height, "captions end above the footer").toBeLessThanOrEqual(footer!.y);
  });
});

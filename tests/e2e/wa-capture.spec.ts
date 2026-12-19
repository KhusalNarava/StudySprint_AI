// Pictures for fix pass W-A: Analytics (black bar, tooltips) and the Workspace Daily chart.
//   E2E_SHOTS_DIR=C:\path\to\shots E2E_SHOT_TAG=after E2E_BASE_URL=http://127.0.0.1:3417 npx playwright test wa-capture
import path from "node:path";
import { expect, gotoView, loadSample, openApp, test } from "./helpers";

const DIR = process.env.E2E_SHOTS_DIR;
const TAG = process.env.E2E_SHOT_TAG ?? "shot";
test.skip(!DIR, "set E2E_SHOTS_DIR to capture screenshots");

test("analytics and daily chart", async ({ page }) => {
  const project = test.info().project.name;
  const shot = (name: string) => page.screenshot({ path: path.join(DIR!, `${TAG}-${project}-${name}.png`), fullPage: true });
  await page.emulateMedia({ colorScheme: "dark" });
  await openApp(page);
  await loadSample(page);
  const chart = page.getByRole("region", { name: "Study time per subject" });
  const daily = chart.getByRole("radio", { name: /^(Daily|Trend)$/ });
  if (await daily.count()) {
    await daily.click({ force: true });
    await chart.scrollIntoViewIfNeeded();
    await shot("workspace-daily");
  }
  await gotoView(page, "analytics");
  await expect(page.getByRole("region", { name: "Effort vs. confidence" })).toBeVisible();
  await shot("analytics");
  const plot = page.locator(".recharts-surface").first();
  if (await plot.count()) { await plot.scrollIntoViewIfNeeded(); const b = await plot.boundingBox(); if (b) await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.55); await page.screenshot({ path: path.join(DIR!, `${TAG}-${project}-matrix-hover.png`) }); }
  // Open the Insights "?" and check the panel stays inside the viewport.
  const insightsHelp = page.getByRole("region", { name: /Insights/ }).getByRole("button", { name: /how|calculated/i }).first();
  if (await insightsHelp.count()) {
    await insightsHelp.click();
    const note = page.getByRole("note").first();
    await expect(note).toBeVisible();
    await page.waitForTimeout(500);
    // Never over the sidebar: the panel starts right of the main nav on desktop.
    const nav = await page.getByRole("navigation", { name: "Main" }).boundingBox();
    const noteBox = await note.boundingBox();
    if (nav && nav.height > 300 && noteBox) expect(noteBox.x).toBeGreaterThanOrEqual(nav.x + nav.width);
    const box = await note.boundingBox();
    const width = page.viewportSize()!.width;
    expect(box!.x).toBeGreaterThanOrEqual(7);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width - 7);
    await page.screenshot({ path: path.join(DIR!, `${TAG}-${project}-insights-popover.png`) });
  }
});

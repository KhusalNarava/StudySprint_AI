// The Analytics "Syllabus & Chapters" card: sample data brings 3 or 4 chapters per subject, ticking a chapter
// updates the percent, and the change survives a reload.
import { expect, gotoView, loadSample, openApp, region, test, waitReady } from "./helpers";

// `next dev` draws its own badge (<nextjs-portal>) that can swallow a tap on a phone. A production build has none.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    });
  });
});

test.describe("Analytics: Syllabus & Chapters", () => {
  test("sample data shows 3 or 4 chapters per subject; a tick updates the percent and survives a reload", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    await gotoView(page, "analytics");

    const card = region(page, "Syllabus & Chapters");
    await expect(card).toBeVisible();
    const rows = card.getByRole("button", { name: / - \d+ of \d+ done, \d+%$/ });
    await expect(rows.first()).toBeVisible();
    const names = await rows.allInnerTexts();
    expect(names.length).toBeGreaterThanOrEqual(5);
    for (const name of names) {
      const total = Number(/of (\d+) done/.exec(name)?.[1]);
      expect(total, name).toBeGreaterThanOrEqual(3);
      expect(total, name).toBeLessThanOrEqual(4);
    }

    // Tick the first unticked chapter of Mathematics.
    const maths = card.getByRole("button", { name: /^Mathematics - / });
    const before = (await maths.innerText()).trim();
    await maths.click();
    const group = card.getByRole("group", { name: "Mathematics chapters" });
    const unticked = group.getByRole("checkbox", { checked: false }).first();
    const title = (await unticked.evaluate((input) => (input.closest("label")?.textContent ?? "").trim()));
    // Click the visible label, as a student does (the real checkbox is a 1 px hidden input).
    await group.locator("label").filter({ hasText: title }).first().click();
    await expect(group.getByRole("checkbox", { name: title })).toBeChecked();
    await expect(maths).not.toHaveText(before);
    const after = (await maths.innerText()).trim();
    expect(Number(/(\d+)%$/.exec(after)?.[1])).toBeGreaterThan(Number(/(\d+)%$/.exec(before)?.[1]));

    await page.reload();
    await waitReady(page);
    const again = region(page, "Syllabus & Chapters");
    const mathsAgain = again.getByRole("button", { name: /^Mathematics - / });
    await expect(mathsAgain).toHaveText(after);
    await mathsAgain.click();
    await expect(again.getByRole("group", { name: "Mathematics chapters" }).getByRole("checkbox", { name: title })).toBeChecked();
  });

  test("the card does not scroll the page sideways", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    await gotoView(page, "analytics");
    await region(page, "Syllabus & Chapters").getByRole("button", { name: /^Mathematics - / }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
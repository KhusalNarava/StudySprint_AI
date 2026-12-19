// The workspace Today card, the celebration on a first save, the mute toggle and the chart switcher.
import { addEntry, expect, loadSample, openApp, region, test, waitReady } from "./helpers";

test.describe("Today card and celebration", () => {
  test("a fresh state shows 0 of 1 subject today with the two first actions", async ({ page }) => {
    await openApp(page);
    const today = region(page, "Today");
    await expect(today).toContainText("0 of 1 subject today");
    await expect(today.getByRole("button", { name: "Log a session" })).toBeVisible();
    await expect(today.getByRole("button", { name: "Load sample data" })).toBeVisible();
  });

  test("one valid save completes the card without leaving the page, and the confetti canvas leaves the page", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4 });

    await expect(region(page, "Today")).toContainText("1 of 1 subject today");
    await expect(region(page, "Today")).toContainText("Today's goal complete");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Study workspace");
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    // The burst draws on a temporary canvas that removes itself when it ends.
    await expect(page.locator('canvas[data-confetti="true"]')).toHaveCount(0, { timeout: 10_000 });
  });

  test("a backdated save does not complete today's goal", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4, date: "2026-12-15" });
    await expect(region(page, "Today")).toContainText("0 of 1 subject today");
  });

  test("the mute toggle keeps its choice after a reload", async ({ page }) => {
    await openApp(page);
    const toggle = page.getByRole("button", { name: "Sound effects" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await waitReady(page);
    await expect(page.getByRole("button", { name: "Sound effects" })).toHaveAttribute("aria-pressed", "false");
  });

  test("the workspace does not scroll sideways", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("Study time chart switcher", () => {
  test("switches between Bars, Donut and Trend, and remembers the choice", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    const card = region(page, "Study time per subject");
    await expect(card.getByRole("radio", { name: "Bars" })).toBeChecked();

    await card.getByText("Donut", { exact: true }).click();
    await expect(card.getByRole("radio", { name: "Donut" })).toBeChecked();
    await expect(card.getByText("Total, 7 days")).toBeVisible();

    await card.getByText("Trend", { exact: true }).click();
    await expect(card.getByRole("radio", { name: "Trend" })).toBeChecked();

    await card.getByText("Donut", { exact: true }).click();
    await page.reload();
    await waitReady(page);
    await expect(region(page, "Study time per subject").getByRole("radio", { name: "Donut" })).toBeChecked();
  });
});

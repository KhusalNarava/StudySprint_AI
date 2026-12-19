// The optional Chapter row of the Log a session dialog: a new chapter from sample data is kept after a reload.
import { addEntry, entryDialog, expect, fillEntry, loadSample, openAddDialog, openApp, test, toasts, waitReady } from "./helpers";

// `next dev` draws its own badge (<nextjs-portal>) over the header on a phone and swallows the first tap.
// It does not exist in a production build, so the spec hides it instead of clicking through it.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    });
  });
});

test.describe("Log a session: Chapter (optional)", () => {
  test("a session logged with a new chapter keeps the chapter and its progress after a reload", async ({ page }, testInfo) => {
    await openApp(page);
    await loadSample(page);
    await openAddDialog(page);
    const dlg = entryDialog(page);
    await expect(dlg.getByRole("button", { name: /^Chapter \(optional\)/ })).toHaveCount(0);

    await fillEntry(page, { subject: "Mathematics", minutes: 25, confidence: 4 });
    const row = dlg.getByRole("button", { name: /^Chapter \(optional\)/ });
    await expect(row).toHaveAttribute("aria-expanded", "false");
    await row.click();
    await dlg.getByRole("textbox", { name: "Add chapter" }).fill("Integration, Limits");
    await dlg.getByRole("button", { name: "Add", exact: true }).click();

    const select = dlg.getByRole("combobox", { name: "Chapter", exact: true });
    // Sample data brings its own Mathematics chapters; the two new ones are appended after them.
    await expect(select.locator("option").first()).toHaveText("No chapter");
    await expect.poll(async () => (await select.locator("option").allTextContents()).slice(-2)).toEqual(["Integration (0%)", "Limits (0%)"]);
    const slider = dlg.getByRole("slider", { name: "Chapter progress now" });
    await slider.fill("60");
    await expect(slider).toHaveValue("60");

    // Every control of the row is a 44 px target on a phone, and the dialog does not scroll sideways.
    if (testInfo.project.name === "mobile") {
      for (const control of [row, select, slider, dlg.getByRole("textbox", { name: "Add chapter" }), dlg.getByRole("button", { name: "Add", exact: true })]) {
        const box = await control.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }

    await dlg.getByRole("button", { name: "Save session" }).click();
    await expect(dlg).toBeHidden();
    await expect(toasts(page, "Session logged").last()).toBeAttached();

    await page.reload();
    await waitReady(page);
    await openAddDialog(page);
    await fillEntry(page, { subject: "Mathematics", minutes: 10 });
    await dlg.getByRole("button", { name: /^Chapter \(optional\)/ }).click();
    const again = dlg.getByRole("combobox", { name: "Chapter", exact: true });
    await expect.poll(async () => (await again.locator("option").allTextContents()).slice(-2)).toEqual(["Integration (60%)", "Limits (0%)"]);
  });

  test("a student who ignores the row saves a session as before", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4 });
    const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem("studysprint_state_v1") ?? "{}"));
    expect(stored.sessions).toHaveLength(1);
    expect("chapterId" in stored.sessions[0]).toBe(false);
    expect("syllabus" in stored).toBe(false);
  });
});
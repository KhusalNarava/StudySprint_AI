// A toast must never paint over the Log dialog. On a phone the toast sits at the bottom, where the dialog's
// confidence row can be, so the dialog has to cover the toast and not the other way round.
import { entryDialog, expect, loadSample, openAddDialog, openApp, test } from "./helpers";

test.describe("toast and Log dialog on a phone", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 1024, "phone and tablet only: desktop keeps its toast column");

  test("the confidence control is not covered by a toast", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
    await loadSample(page);
    const toast = page.getByRole("region", { name: /Notifications/ }).locator("li").filter({ hasText: "Sample data loaded" }).first();
    await expect(toast).toBeVisible();

    await openAddDialog(page);
    await expect(toast, "the toast is still on screen under the dialog").toBeAttached();
    const confidence = entryDialog(page).getByRole("radiogroup");
    const toastBox = await toast.boundingBox();
    expect(toastBox, "toast is drawn").not.toBeNull();

    // An open dialog turns off pointer events outside itself, which hides the toast from elementFromPoint even when it paints on top.
    // Turn them back on for the toast so the check follows what is painted.
    await page.addStyleTag({ content: "ol[tabindex], ol[tabindex] * { pointer-events: auto !important }" });

    // Scroll the dialog body until the confidence row sits at the toast's height, the worst case for an overlap.
    await confidence.evaluate((group, toastCentre) => {
      const groupCentre = group.getBoundingClientRect().top + group.getBoundingClientRect().height / 2;
      for (let el = group.parentElement; el; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY !== "visible") {
          el.scrollTop += groupCentre - toastCentre;
          return;
        }
      }
    }, toastBox!.y + toastBox!.height / 2);

    // Each choice: the topmost element at its centre must be inside the dialog and never inside a toast.
    const topmost = await confidence.locator("label").evaluateAll((labels) =>
      labels.map((label) => {
        const box = label.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return {
          text: (label.textContent ?? "").trim(),
          y: Math.round(box.y),
          inDialog: Boolean(hit?.closest('[role="dialog"]')),
          inToast: Boolean(hit?.closest("[data-radix-toast-viewport], ol[tabindex]")),
        };
      }),
    );
    expect(topmost.length, "five confidence choices").toBe(5);
    for (const choice of topmost) {
      expect(choice.inToast, `choice ${choice.text} is under a toast`).toBe(false);
      expect(choice.inDialog, `choice ${choice.text} is reachable inside the dialog`).toBe(true);
    }
    const stillBehind = await toast.boundingBox();
    expect(stillBehind!.y, "the confidence row was scrolled to the toast's height").toBeLessThanOrEqual(topmost[0].y + 60);
    expect(topmost[0].y, "the confidence row was scrolled to the toast's height").toBeGreaterThan(stillBehind!.y - 60);
  });
});
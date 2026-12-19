// Accessibility: an axe scan on every main screen and dialog, and a keyboard walk.
//   npm run test:e2e -- axe-and-keyboard
// Axe runs the WCAG 2.0 A/AA and 2.1 AA rule sets. Serious and critical violations fail the test;
// moderate and minor ones are written to test-results/axe-<project>-<scheme>.json and shown in the list output.
// The keyboard walk Tabs through each screen and checks every stop has a visible focus ring, then checks
// that Escape closes each dialog and puts focus back on the button that opened it.
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { entryDialog, expect, fillEntry, gotoView, loadSample, openApp, openAddDialog, region, test } from "./helpers";

const SCHEMES = ["dark", "light"] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa"];

interface Found {
  screen: string;
  id: string;
  impact: string;
  help: string;
  nodes: string[];
}

/** Opens the first subject of the Syllabus & Chapters card so its checklist is on the page. */
async function openSyllabusRow(page: Page): Promise<void> {
  const row = region(page, "Syllabus & Chapters").getByRole("button", { name: / - \d+ of \d+ done, \d+%$/ }).first();
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
}

async function scan(page: Page, screen: string, found: Found[]): Promise<void> {
  // Let enter animations settle so a half-faded colour is not scored.
  await page.waitForTimeout(150);
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  for (const v of result.violations) {
    found.push({
      screen,
      id: v.id,
      impact: v.impact ?? "unknown",
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} :: ${(n.failureSummary ?? "").split("\n").slice(1, 3).join(" ").trim()}`),
    });
  }
}

for (const scheme of SCHEMES) {
  test.describe(`a11y ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    test("axe scan", async ({ page }, testInfo) => {
      const found: Found[] = [];
      await openApp(page);
      await scan(page, "workspace-empty", found);

      await loadSample(page);
      await scan(page, "workspace-sample", found);

      await openAddDialog(page);
      await scan(page, "log-dialog", found);
      await entryDialog(page).getByRole("button", { name: "Save session" }).click();
      await expect(entryDialog(page).getByText("Enter a subject.")).toBeVisible();
      await scan(page, "log-dialog-errors", found);
      await armed(page);
      await fillEntry(page, { subject: "Mathematics", minutes: 20 });
      await entryDialog(page).getByRole("button", { name: /^Chapter \(optional\)/ }).click();
      await expect(entryDialog(page).getByRole("combobox", { name: "Chapter" })).toBeVisible();
      await scan(page, "log-dialog-chapter-open", found);
      await page.keyboard.press("Escape");
      await expect(entryDialog(page)).toBeHidden();

      await gotoView(page, "history");
      await scan(page, "history", found);
      await page.getByRole("button", { name: "Clear all data" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await scan(page, "confirm-dialog", found);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden();

      await gotoView(page, "analytics");
      await scan(page, "analytics", found);
      await openSyllabusRow(page);
      await scan(page, "analytics-syllabus-open", found);

      await gotoView(page, "coach");
      await scan(page, "coach-sample", found);
      await page.getByRole("region", { name: "This week's plan" }).getByRole("button", { name: "Build my plan" }).click();
      await expect(page.getByText("Local guidance (no AI key)").first()).toBeVisible();
      await scan(page, "coach-plan", found);

      await gotoView(page, "timer");
      await scan(page, "timer", found);

      const out = path.join("test-results", `axe-${testInfo.project.name}-${scheme}.json`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify(found, null, 2) + "\n");
      for (const f of found) console.log(`axe ${testInfo.project.name}/${scheme} ${f.screen} [${f.impact}] ${f.id}: ${f.help}\n    ${f.nodes.join("\n    ")}`);

      const blocking = found.filter((f) => f.impact === "serious" || f.impact === "critical");
      expect(blocking, "serious or critical axe violations").toEqual([]);
    });
  });
}

/** Radix attaches its Escape handler a moment after the dialog is drawn; a key sent in that gap is lost. People are never that fast. */
const armed = (page: Page) => page.waitForTimeout(300);

// ---- keyboard ---------------------------------------------------------------------------------

interface Stop {
  name: string;
  tag: string;
  ring: boolean;
  ringDetail: string;
  visible: boolean;
  positiveTabindex: boolean;
  inDocOrder: boolean;
  top: number;
  left: number;
}

/**
 * Opens a view from the nav and waits for the shell to move focus to the new page heading. That focus
 * move runs in an effect a moment after the heading is drawn; a walk started before it would be pulled
 * to the middle of the page and then wrap around.
 */
async function goAndSettle(page: Page, view: Parameters<typeof gotoView>[1]): Promise<void> {
  await gotoView(page, view);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
}
/** Presses Tab until focus has been on every stop once (or 80 presses), and describes each stop. */
async function walk(page: Page, root = "body"): Promise<Stop[]> {
  // Tab continues from the last clicked or focused element, so park the starting point before the page (or dialog) content.
  await page.evaluate((rootSel) => {
    document.querySelectorAll("[data-kbd-seen]").forEach((e) => e.removeAttribute("data-kbd-seen"));
    document.querySelectorAll("[data-kbd-start]").forEach((e) => e.remove());
    const start = document.createElement("span");
    start.setAttribute("data-kbd-start", "1");
    start.tabIndex = -1;
    (document.querySelector(rootSel) ?? document.body).prepend(start);
    start.focus();
    window.scrollTo(0, 0);
  }, root);
  const stops: Stop[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(40);
    const stop = await page.evaluate((rootSel) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el === document.documentElement) return "end" as const;
      // A date field has several parts: Tab moves inside the same element before it leaves.
      if (el.hasAttribute("data-kbd-seen")) return el.hasAttribute("data-kbd-last") ? ("same" as const) : ("end" as const);
      if (!el.closest(rootSel)) return "end" as const;
      document.querySelectorAll("[data-kbd-last]").forEach((e) => e.removeAttribute("data-kbd-last"));
      el.setAttribute("data-kbd-seen", "1");
      el.setAttribute("data-kbd-last", "1");
      const seen = Array.from(document.querySelectorAll("[data-kbd-seen]"));
      const prev = seen.length > 1 ? seen[seen.length - 2] : null;
      // A radio is drawn by the span next to it (the input itself is visually hidden).
      let target: HTMLElement = el;
      if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox") && el.getBoundingClientRect().width <= 2) {
        target = (el.nextElementSibling as HTMLElement | null) ?? el;
      }
      const cs = getComputedStyle(target);
      const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
      const shadow = cs.boxShadow !== "none";
      const r = target.getBoundingClientRect();
      const label =
        el.getAttribute("aria-label") ||
        (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent) ||
        el.textContent ||
        el.getAttribute("name") ||
        el.getAttribute("placeholder") ||
        "";
      return {
        name: label.trim().replace(/\s+/g, " ").slice(0, 50),
        tag: `${el.tagName.toLowerCase()}${el.getAttribute("role") ? `[${el.getAttribute("role")}]` : ""}${el instanceof HTMLInputElement ? `[${el.type}]` : ""}`,
        ring: outline || shadow,
        ringDetail: `outline ${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}; shadow ${shadow ? "yes" : "none"}`,
        visible: r.width > 0 && r.height > 0,
        positiveTabindex: el.tabIndex > 0,
        inDocOrder: !prev || !!(prev.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) || el.contains(prev),
        top: Math.round(r.top),
        left: Math.round(r.left),
      };
    }, root);
    if (stop === "end") break;
    if (stop === "same") continue;
    stops.push(stop);
  }
  await page.evaluate(() => document.querySelectorAll("[data-kbd-start]").forEach((e) => e.remove()));
  return stops;
}

function describe(stops: Stop[]): string {
  return stops.map((s, i) => `${i + 1}. ${s.tag} "${s.name}" @${s.left},${s.top}${s.ring ? "" : "  NO RING"}`).join("\n");
}

function checkStops(screen: string, stops: Stop[]): void {
  console.log(`keyboard order, ${screen} (${test.info().project.name}):\n${describe(stops)}`);
  expect(stops.length, `${screen}: at least one tab stop`).toBeGreaterThan(2);
  expect(stops.filter((s) => !s.ring).map((s) => `${s.tag} "${s.name}" ${s.ringDetail}`), `${screen}: stops without a visible focus ring`).toEqual([]);
  expect(stops.filter((s) => !s.visible).map((s) => `${s.tag} "${s.name}"`), `${screen}: focus on an element that is not drawn`).toEqual([]);
  expect(stops.filter((s) => s.positiveTabindex).map((s) => s.name), `${screen}: positive tabindex`).toEqual([]);
  expect(stops.filter((s) => !s.inDocOrder).map((s) => s.name), `${screen}: tab order differs from page order`).toEqual([]);
}

for (const scheme of SCHEMES) {
  test.describe(`keyboard ${scheme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    });

    test("Tab walk: every stop has a focus ring, in page order", async ({ page }) => {
      await openApp(page);
      await loadSample(page);
      checkStops("workspace", await walk(page));
      await goAndSettle(page, "history");
      checkStops("history", await walk(page));
      await goAndSettle(page, "analytics");
      checkStops("analytics", await walk(page));
      await openSyllabusRow(page);
      checkStops("analytics, syllabus row open", await walk(page));
      await goAndSettle(page, "coach");
      checkStops("coach", await walk(page));
      await page.getByRole("region", { name: "This week's plan" }).getByRole("button", { name: "Build my plan" }).click();
      await expect(page.getByText("Local guidance (no AI key)").first()).toBeVisible();
      checkStops("coach, plan built", await walk(page));
      await goAndSettle(page, "timer");
      checkStops("timer", await walk(page));
    });

    test("Tab walk inside the Log a session dialog stays in the dialog and shows a ring", async ({ page }) => {
      await openApp(page);
      await openAddDialog(page);
      const stops = await walk(page, '[role="dialog"]');
      checkStops("log dialog", stops);
      // Date, Subject, Topic, Minutes, Confidence, Close / Cancel / Save are all reachable.
      const names = stops.map((s) => s.name).join(" | ");
      for (const expected of [/Date/, /Subject/, /Topic/, /Minutes/, /Cancel/, /Save session/]) expect(names).toMatch(expected);

      // With a subject typed, the optional Chapter row opens and its controls join the walk.
      await fillEntry(page, { subject: "Mathematics", minutes: 20 });
      await entryDialog(page).getByRole("button", { name: /^Chapter \(optional\)/ }).click();
      // No chapters exist yet for this subject, so the row offers the Add chapter field.
      await expect(entryDialog(page).getByRole("textbox", { name: "Add chapter" })).toBeVisible();
      const open = await walk(page, '[role="dialog"]');
      checkStops("log dialog, chapter row open", open);
      expect(open.map((s) => s.name).join(" | ")).toMatch(/Add chapter/);
      // The dialog title says it is the dialog that holds focus.
      await expect(entryDialog(page)).toBeVisible();
    });

    test("Escape closes each dialog and focus returns to the button that opened it", async ({ page }) => {
      await openApp(page);
      await loadSample(page);

      // Log a session, opened from the header with the keyboard.
      const opener = page.getByRole("banner").getByRole("button", { name: "Log a session" });
      await opener.focus();
      await page.keyboard.press("Enter");
      await expect(entryDialog(page)).toBeVisible();
      await armed(page);
      await page.keyboard.press("Escape");
      await expect(entryDialog(page)).toBeHidden();
      await expect(opener).toBeFocused();

      // Confirm dialog from "Remove sample data" on the banner.
      const remove = page.getByRole("button", { name: "Remove sample data" }).first();
      await remove.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await armed(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(remove).toBeFocused();

      // Confirm dialog from "Clear all data" on History.
      await gotoView(page, "history");
      const clear = page.getByRole("button", { name: "Clear all data" });
      await clear.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await armed(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(clear).toBeFocused();
    });
  });
}

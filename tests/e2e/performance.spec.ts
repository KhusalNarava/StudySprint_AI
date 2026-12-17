// First-load sanity on the production build: time to a usable workspace, layout shift, and that the
// main controls do not move when hydration finishes. Numbers are written to E2E_SHOTS_DIR/perf-*.json
// when that variable is set. No network throttling: these are best-case numbers on a local server.
import fs from "node:fs";
import path from "node:path";
import { expect, openApp, test, waitReady } from "./helpers";

type Rect = { x: number; y: number; w: number; h: number };

async function seedSample(page: import("@playwright/test").Page): Promise<void> {
  await openApp(page);
  await page.getByRole("button", { name: "Load sample data" }).first().click();
  await expect(page.getByText("Sample data is loaded (fictional)").first()).toBeVisible();
}

for (const populated of [false, true]) {
  for (const view of ["workspace", "history", "analytics", "timer"] as const) {
    test(`first load of ${view} (${populated ? "with sample data" : "empty"}): usable fast, no layout shift`, async ({ page, browser }) => {
      let storageState: Awaited<ReturnType<ReturnType<typeof page.context>["storageState"]>> | undefined;
      if (populated) {
        await seedSample(page);
        storageState = await page.context().storageState();
      }
      const ctx = await browser.newContext({
        storageState,
        locale: "en-US",
        timezoneId: "Asia/Calcutta",
        viewport: page.viewportSize()!,
        hasTouch: (page.viewportSize()?.width ?? 0) < 768,
      });
      const p = await ctx.newPage();
      const problems: string[] = [];
      p.on("console", (m) => (m.type() === "error" || m.type() === "warning") && problems.push(m.text()));
      p.on("pageerror", (e) => problems.push(e.message));
      await p.addInitScript(() => {
        const w = window as unknown as Record<string, unknown>;
        w.__cls = 0;
        w.__shifts = [];
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node?: Node }[] }[]) {
            if (e.hadRecentInput) continue;
            (w.__cls as number) += e.value;
            (w.__shifts as unknown[]).push({ value: e.value, nodes: (e.sources ?? []).map((s) => (s.node as Element | undefined)?.tagName ?? "?") });
          }
        }).observe({ type: "layout-shift", buffered: true });
        // First position of the header button and the nav, as soon as they exist.
        const rect = (el: Element): Rect => {
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        };
        const find = () => {
          const add = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Add study entry");
          const nav = document.querySelector("nav a");
          if (add && nav && !w.__armed) {
            w.__armed = true;
            // Two frames later, so the stylesheet has been applied: this is the first painted position.
            requestAnimationFrame(() => requestAnimationFrame(() => (w.__first = { add: rect(add), nav: rect(nav), at: performance.now() })));
          }
        };
        new MutationObserver(find).observe(document, { childList: true, subtree: true });
      });
      const started = Date.now();
      await p.goto(`/#${view}`, { waitUntil: "commit" });
      await waitReady(p);
      const usableMs = await p.evaluate(() => performance.now());
      await p.waitForLoadState("networkidle");
      await p.waitForTimeout(400); // let late shifts register (a settle time, not a wait for a condition)
      const m = await p.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
        const w = window as unknown as { __cls: number; __shifts: unknown[]; __first?: { add: Rect; nav: Rect } };
        const add = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Add study entry")!;
        const r = add.getBoundingClientRect();
        const rn = document.querySelector("nav a")!.getBoundingClientRect();
        return {
          fcp,
          domContentLoaded: nav.domContentLoadedEventEnd,
          load: nav.loadEventEnd,
          transferKB: Math.round(performance.getEntriesByType("resource").reduce((s, e) => s + ((e as PerformanceResourceTiming).transferSize || 0), 0) / 1024),
          cls: w.__cls,
          shifts: w.__shifts,
          first: w.__first,
          final: { add: { x: Math.round(r.x), y: Math.round(r.y) }, nav: { x: Math.round(rn.x), y: Math.round(rn.y) } },
        };
      });
      const record = { view, populated, project: test.info().project.name, usableMs: Math.round(usableMs), wallMs: Date.now() - started, ...m };
      test.info().annotations.push({ type: "perf", description: JSON.stringify({ ...record, shifts: undefined }) });
      if (process.env.E2E_SHOTS_DIR) {
        fs.mkdirSync(process.env.E2E_SHOTS_DIR, { recursive: true });
        fs.writeFileSync(path.join(process.env.E2E_SHOTS_DIR, `perf-${record.project}-${view}-${populated ? "populated" : "empty"}.json`), JSON.stringify(record, null, 2));
      }
      await ctx.close();
      expect(problems, "console problems").toEqual([]);
      expect(usableMs, "time to a usable workspace (ms, local server)").toBeLessThan(2500);
      expect(m.cls, `layout shift ${JSON.stringify(m.shifts)}`).toBeLessThan(0.1);
      if (m.first) {
        expect(Math.abs(m.first.add.x - m.final.add.x) + Math.abs(m.first.add.y - m.final.add.y), "header button moved after first paint").toBeLessThanOrEqual(1);
        expect(Math.abs(m.first.nav.x - m.final.nav.x) + Math.abs(m.first.nav.y - m.final.nav.y), "nav link moved after first paint").toBeLessThanOrEqual(1);
      }
    });
  }
}

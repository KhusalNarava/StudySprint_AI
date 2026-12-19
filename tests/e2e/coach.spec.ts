// The Coach screen with no AI key: the real /api/coach route answers with local guidance, nothing leaves the machine.
//   E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test coach
// Set E2E_SHOTS_DIR to also save screenshots (375 px phone and 1440 px desktop, dark and light).
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, isMobile, openApp, test, waitReady } from "./helpers";

const SHOTS = process.env.E2E_SHOTS_DIR;
const SEARCH_URL = /^https:\/\/www\.youtube\.com\/results\?search_query=/;

async function shot(page: Page, scheme: string, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(700); // let the fade-up settle
  const project = isMobile(page) ? "375" : "1440";
  await page.screenshot({ path: path.join(SHOTS, `${project}-${scheme}-${name}.png`), fullPage: true });
}

async function noSideScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(0);
}

for (const scheme of ["dark", "light"] as const) {
  test(`coach with no key: sample data, local plan, save, reload, rebalance, ask (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, "#coach");
    const plan = page.getByRole("region", { name: "This week's plan" });
    const rebalance = page.getByRole("region", { name: "I fell behind" });
    const ask = page.getByRole("region", { name: "Ask the coach" });

    // Empty: explains itself and offers sample data.
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    await shot(page, scheme, "coach-empty");
    await page.getByRole("button", { name: "Load sample data" }).click();
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toHaveCount(0);

    // Plan: local badge, never the AI badge, search links only.
    const build = plan.getByRole("button", { name: "Build my plan" });
    if (isMobile(page)) expect((await build.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    await build.click();
    await expect(plan.getByText("Local guidance (no AI key)")).toBeVisible();
    await expect(page.getByText("AI suggestion")).toHaveCount(0);
    const links = plan.getByRole("link", { name: /Search YouTube/ });
    expect(await links.count()).toBeGreaterThan(0);
    for (const href of await links.evaluateAll((els) => els.map((el) => el.getAttribute("href") ?? ""))) {
      expect(href).toMatch(SEARCH_URL);
    }
    await expect(links.first()).toHaveAttribute("rel", "noopener noreferrer");
    await noSideScroll(page);
    await shot(page, scheme, "coach-plan");

    // Keep it, reload, it is still there.
    await plan.getByRole("button", { name: "Use this plan" }).click();
    await expect(plan.getByRole("heading", { name: "Your saved plan" })).toBeVisible();
    await page.reload();
    await waitReady(page);
    await expect(plan.getByRole("heading", { name: "Your saved plan" })).toBeVisible();
    await expect(plan.getByText("Local guidance (no AI key)")).toBeVisible();

    // Rebalance shows the old and the revised plan, and changes nothing until chosen.
    await rebalance.getByRole("button", { name: "Revise my plan" }).click();
    await expect(rebalance.getByRole("heading", { name: "Your plan" })).toBeVisible();
    await expect(rebalance.getByRole("heading", { name: "Revised plan" })).toBeVisible();
    await noSideScroll(page);
    await shot(page, scheme, "coach-rebalance");
    await rebalance.getByRole("button", { name: "Keep my plan" }).click();
    await expect(rebalance.getByRole("heading", { name: "Revised plan" })).toHaveCount(0);

    // Ask: short answer, next steps that open existing screens.
    await ask.getByRole("textbox", { name: /Your question/ }).fill("How should I revise my weakest subject?");
    await ask.getByRole("button", { name: "Ask the coach" }).click();
    await expect(ask.getByText("Local guidance (no AI key)")).toBeVisible();
    await expect(ask.getByRole("list", { name: "Next steps" })).toBeVisible();
    await shot(page, scheme, "coach-ask");

    // The disclosure names what is sent.
    await page.getByText("Show what is sent").click();
    await expect(page.getByText(/Not sent: your session list and any ids/)).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);

    // Clear plan removes it for good.
    await plan.getByRole("button", { name: "Clear plan" }).click();
    await expect(plan.getByRole("heading", { name: "Your saved plan" })).toHaveCount(0);
    await page.reload();
    await waitReady(page);
    await expect(plan.getByRole("heading", { name: "Your saved plan" })).toHaveCount(0);
  });
}

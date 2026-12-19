// The evaluator path (TRD 14.3, steps 1 to 10 plus the Phase 2 screens) and the QA matrix rows
// that belong to Phases 1 and 2. Runs at 375x800 (project "mobile") and 1440x900 ("desktop").
// The clock is fixed to Fri 18 Dec 2026 10:00 (Asia/Calcutta); nothing waits in real time.
import {
  TODAY,
  addEntry,
  daysAgo,
  daysAhead,
  entryDialog,
  expect,
  fillEntry,
  gotoView,
  historyRows,
  loadSample,
  openAddDialog,
  openApp,
  region,
  showHistoryFilters,
  test,
  toasts,
  waitReady,
} from "./helpers";

const STORAGE_KEY = "studysprint_state_v1";

test.describe("step 1 - QA-01: clean first open", () => {
  test("opens straight into the working workspace, no login, no wizard, no hero wall", async ({ page }) => {
    await openApp(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Study workspace");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/sign in|log in|password|welcome to|get started/i)).toHaveCount(0);
    // The primary action is above the fold and the empty state explains the next step.
    const add = page.getByRole("banner").getByRole("button", { name: "New session" });
    const box = await add.boundingBox();
    expect(box!.y + box!.height).toBeLessThan(page.viewportSize()!.height);
    await expect(region(page, "Today")).toContainText("0 of 1 subject today");
    await expect(page.getByRole("button", { name: "Load sample data" })).toBeVisible();
    // Nothing fabricated: no totals before any record exists.
    await expect(region(page, "Last 7 days")).toHaveCount(0);
    // The exam is optional and never blocks.
    await expect(region(page, "Exam")).toContainText("This is optional");
    // The first heading is within the first screen (no hero pushing the workspace down).
    const h1 = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(h1!.y).toBeLessThan(200);
  });
});

test.describe("step 2 - QA-02: add a valid session", () => {
  test("saves, confirms, and lists newest first (date desc, then created desc)", async ({ page }) => {
    await openApp(page, "#history");
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    await addEntry(page, { date: daysAgo(2), subject: "Chemistry", topic: "Bonding", minutes: 40, confidence: 3 });
    await addEntry(page, { date: TODAY, subject: "Physics", minutes: 30, confidence: 4 });
    await addEntry(page, { date: daysAgo(2), subject: "Mathematics", minutes: 50, confidence: 5 });
    const rows = historyRows(page);
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("Physics");
    await expect(rows.nth(1)).toContainText("Mathematics"); // same date as Chemistry, created later
    await expect(rows.nth(2)).toContainText("Chemistry");
    await expect(rows.nth(2)).toContainText("Bonding");
    await expect(page.getByText("Showing 3 of 3 sessions")).toBeVisible();
  });

  test("subject suggestions offer earlier subjects; topic is optional; confidence has no default", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Biology", minutes: 20, confidence: 2 });
    await openAddDialog(page);
    const dlg = entryDialog(page);
    await expect(dlg.getByRole("textbox", { name: /^Date/ })).toHaveValue(TODAY);
    expect(await dlg.locator("datalist option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual(["Biology"]);
    for (const radio of await dlg.getByRole("radio").all()) await expect(radio).not.toBeChecked();
    await expect(dlg.getByRole("textbox", { name: /^Topic/ })).toHaveAccessibleName(/optional/i);
  });
});

test.describe("step 3 - QA-03 to QA-08: invalid values are refused inline", () => {
  test("empty form: field messages, focus on first error, nothing saved", async ({ page }) => {
    await openApp(page);
    await openAddDialog(page);
    const dlg = entryDialog(page);
    await dlg.getByRole("button", { name: "Save session" }).click();
    await expect(dlg.getByText("Enter a subject.")).toBeVisible();
    await expect(dlg.getByText("Enter the minutes you studied.")).toBeVisible();
    await expect(dlg.getByText("Choose a confidence rating from 1 to 5.")).toBeVisible();
    await expect(dlg.getByRole("combobox", { name: /^Subject/ })).toBeFocused();
    await expect(dlg.getByRole("combobox", { name: /^Subject/ })).toHaveAttribute("aria-invalid", "true");
    await expect(dlg.getByRole("textbox", { name: /^Minutes/ })).toHaveAttribute("aria-invalid", "true");
    await expect(dlg).toBeVisible();
    await dlg.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText(/^Saved:/)).toHaveCount(0);
    await gotoView(page, "history");
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
  });

  test("QA-03 blank subject, QA-04 minutes 0 / -20, QA-05 decimals, over-limit values", async ({ page }) => {
    await openApp(page);
    await openAddDialog(page);
    const dlg = entryDialog(page);
    const save = dlg.getByRole("button", { name: "Save session" });
    const minutes = dlg.getByRole("textbox", { name: /^Minutes/ });
    await fillEntry(page, { subject: "   ", minutes: 30, confidence: 3 });
    await save.click();
    await expect(dlg.getByText("Enter a subject.")).toBeVisible();
    await dlg.getByRole("combobox", { name: /^Subject/ }).fill("Mathematics");
    for (const [value, message] of [
      ["0", "Enter minutes between 1 and 1440."],
      ["-20", "Enter minutes between 1 and 1440."],
      ["1441", "Enter minutes between 1 and 1440."],
      ["2.5", "Minutes must be a whole number with no decimals."],
    ] as const) {
      await minutes.fill(value);
      await save.click();
      await expect(dlg.getByText(message), `minutes ${value}`).toBeVisible();
      await expect(dlg).toBeVisible();
    }
    await minutes.fill("abc");
    await save.click();
    await expect(minutes).toHaveAttribute("aria-invalid", "true");
    // Entered values are kept after a failed save.
    await expect(dlg.getByRole("combobox", { name: /^Subject/ })).toHaveValue("Mathematics");
    await dlg.getByRole("combobox", { name: /^Subject/ }).fill("x".repeat(61));
    await minutes.fill("30");
    await save.click();
    await expect(dlg.getByText("Subject must be 60 characters or fewer.")).toBeVisible();
  });

  test("QA-06 confidence is required and only 1 to 5 can be chosen; QA-07 future date; QA-08 missing or too-old date", async ({ page }) => {
    await openApp(page);
    await openAddDialog(page);
    const dlg = entryDialog(page);
    const save = dlg.getByRole("button", { name: "Save session" });
    await expect(dlg.getByRole("radio")).toHaveCount(5); // 0 and 6 cannot be entered at all
    await fillEntry(page, { subject: "Mathematics", minutes: 30 });
    await save.click();
    await expect(dlg.getByText("Choose a confidence rating from 1 to 5.")).toBeVisible();
    await dlg.getByRole("radiogroup").locator("label").filter({ hasText: /^3$/ }).click();
    const date = dlg.getByRole("textbox", { name: /^Date/ });
    await date.fill(daysAhead(1));
    await save.click();
    await expect(dlg.getByText("The date cannot be in the future.")).toBeVisible();
    await date.fill("");
    await save.click();
    await expect(dlg.getByText("Choose a date.")).toBeVisible();
    await date.fill("2019-12-31");
    await save.click();
    await expect(date).toHaveAttribute("aria-invalid", "true");
    await expect(dlg).toBeVisible();
    await expect(page.getByText(/^Saved:/)).toHaveCount(0);
  });

  test("QA-08 impossible stored date (2026-02-30) is not trusted: app starts fresh with a notice", async ({ page }) => {
    await page.addInitScript(
      ([key, bad]) => {
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(
            key,
            JSON.stringify({
              schemaVersion: 1,
              weeklyGoalMinutes: 600,
              sessions: [{ id: "x1", date: bad, subject: "Math", subjectKey: "math", topic: "", minutes: 30, selfReportedConfidence: 3, createdAt: 1, updatedAt: 1 }],
            }),
          );
        }
      },
      [STORAGE_KEY, "2026-02-30"],
    );
    await openApp(page);
    await expect(region(page, "Today")).toContainText("0 of 1 subject today");
    await expect(page.getByText(/could not be read, so the app started fresh|different version/)).toBeVisible();
  });
});

test.describe("step 4 - QA-11: persistence", () => {
  test("data survives a refresh and a brand new browser context that carries the same site storage", async ({ page, browser }) => {
    await openApp(page);
    await addEntry(page, { subject: "Mathematics", topic: "Limits", minutes: 45, confidence: 4 });
    await page.reload();
    await waitReady(page);
    await expect(region(page, "Last 7 days")).toContainText("45 min");
    await gotoView(page, "history");
    await expect(historyRows(page)).toHaveCount(1);
    const raw = await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
    expect(JSON.parse(raw!).sessions).toHaveLength(1);
    // Reopened browser: a new context given the saved storage still shows the record.
    const state = await page.context().storageState();
    const ctx = await browser.newContext({ storageState: state, locale: "en-US", timezoneId: "Asia/Calcutta", viewport: page.viewportSize()! });
    const page2 = await ctx.newPage();
    await openApp(page2, "#history");
    await expect(historyRows(page2)).toHaveCount(1);
    await expect(historyRows(page2).first()).toContainText("Mathematics");
    await ctx.close();
  });

  test("a fresh incognito-like context starts empty (no leakage between contexts)", async ({ page }) => {
    await openApp(page, "#history");
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).toBeNull();
  });
});

test.describe("step 5 - QA-12: edit updates everything at once", () => {
  test("totals, weakest subject, alerts and the chart data change after an edit; a bad edit corrupts nothing", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Chemistry", minutes: 60, confidence: 2 });
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4 });
    await expect(region(page, "Last 7 days")).toContainText("1 h 30 min");
    await expect(region(page, "Weakest subject")).toContainText("Chemistry");
    await expect(region(page, "Alerts")).toContainText("Chemistry has the lowest average confidence");
    await expect(region(page, "Alerts")).toContainText("8 hours 30 minutes short");

    await gotoView(page, "history");
    await page.getByRole("button", { name: /^Edit session: Chemistry/ }).click();
    const dlg = entryDialog(page);
    await expect(dlg).toHaveAccessibleName("Edit session");
    await expect(dlg.getByRole("combobox", { name: /^Subject/ })).toHaveValue("Chemistry");
    await expect(dlg.getByRole("textbox", { name: /^Minutes/ })).toHaveValue("60");
    await expect(dlg.getByRole("radio", { name: "2" })).toBeChecked();
    // A bad edit is refused and then cancelled: the record is unchanged.
    await dlg.getByRole("textbox", { name: /^Minutes/ }).fill("0");
    await dlg.getByRole("button", { name: "Save changes" }).click();
    await expect(dlg.getByText("Enter minutes between 1 and 1440.")).toBeVisible();
    await dlg.getByRole("button", { name: "Cancel" }).click();
    await expect(historyRows(page).filter({ hasText: "Chemistry" })).toContainText("1 h");
    // A good edit.
    await page.getByRole("button", { name: /^Edit session: Chemistry/ }).click();
    await dlg.getByRole("textbox", { name: /^Minutes/ }).fill("120");
    await dlg.getByRole("radiogroup").locator("label").filter({ hasText: /^5$/ }).click();
    await dlg.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Updated: Chemistry, 120 min", { exact: true })).toBeVisible();
    await expect(historyRows(page).filter({ hasText: "Chemistry" })).toContainText("2 h");

    await gotoView(page, "workspace");
    await expect(region(page, "Last 7 days")).toContainText("2 h 30 min");
    await expect(region(page, "Weakest subject")).toContainText("Physics");
    await expect(region(page, "Alerts")).not.toContainText("Chemistry has the lowest average confidence");
    await expect(region(page, "Alerts")).toContainText("7 hours 30 minutes short");
    await expect(region(page, "Study time per subject")).toContainText("2 h");
  });
});

test.describe("step 6 - QA-13: delete recalculates, Undo restores", () => {
  test("delete is instant with an Undo message; totals follow; Undo puts the same record back", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4 });
    await addEntry(page, { subject: "Chemistry", minutes: 60, confidence: 2 });
    await gotoView(page, "history");
    await page.getByRole("button", { name: /^Delete session: Chemistry/ }).click();
    await expect(page.getByText("Deleted: Chemistry")).toBeVisible();
    await expect(historyRows(page)).toHaveCount(1);
    await gotoView(page, "workspace");
    await expect(region(page, "Last 7 days")).toContainText("30 min");
    await expect(region(page, "Weakest subject")).toContainText("Physics");
    await expect(region(page, "Alerts")).not.toContainText("Chemistry");
    // Earlier "Session logged" toasts also carry an Undo button; take the one on the delete message.
    await toasts(page, "Deleted: Chemistry").getByRole("button", { name: "Undo" }).click();
    await expect(region(page, "Last 7 days")).toContainText("1 h 30 min");
    await expect(region(page, "Weakest subject")).toContainText("Chemistry");
    await gotoView(page, "history");
    await expect(historyRows(page)).toHaveCount(2);
  });

  test("deleting the last entry returns to the honest empty state", async ({ page }) => {
    await openApp(page, "#history");
    await addEntry(page, { subject: "Physics", minutes: 30, confidence: 4 });
    await page.getByRole("button", { name: /^Delete session: Physics/ }).click();
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    await gotoView(page, "workspace");
    await expect(region(page, "Last 7 days")).toHaveCount(0);
  });
});

test.describe("step 7 - QA-14, QA-15: filters", () => {
  test("subject + date range + search combine with AND; counts, no-results, Reset filters", async ({ page }) => {
    await openApp(page, "#history");
    await loadSample(page);
    await expect(page.getByText("Showing 25 of 25 sessions")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reset filters" })).toHaveCount(0);
    await showHistoryFilters(page);

    await page.getByRole("combobox", { name: "Subject" }).selectOption({ label: "Physics" });
    await expect(page.getByText(/Showing 7 of 25 sessions/)).toBeVisible();
    await expect(page.getByText("1 filter active.")).toBeVisible();
    await page.getByRole("textbox", { name: "From date" }).fill(daysAgo(5));
    await expect(page.getByText(/Showing 4 of 25 sessions/)).toBeVisible();
    await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("optics");
    await expect(page.getByText(/Showing 3 of 25 sessions/)).toBeVisible();
    await expect(page.getByText("3 filters active.")).toBeVisible();
    await page.getByRole("textbox", { name: "To date" }).fill(daysAgo(1));
    await expect(page.getByText(/Showing 2 of 25 sessions/)).toBeVisible();
    await expect(historyRows(page)).toHaveCount(2);
    for (let i = 0; i < 2; i++) await expect(historyRows(page).nth(i)).toContainText("Optics");

    await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("zzz-nothing");
    await expect(page.getByRole("heading", { name: "No sessions match these filters" })).toBeVisible();
    await expect(page.getByText(/Your sessions are still saved/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toHaveCount(0); // distinct from "no records ever"

    await page.getByRole("button", { name: "Reset filters" }).click();
    await showHistoryFilters(page);
    await expect(page.getByText("Showing 25 of 25 sessions")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Subject" })).toHaveValue("");
    await expect(page.getByRole("textbox", { name: "From date" })).toHaveValue("");
    await expect(page.getByRole("searchbox", { name: "Search subject or topic" })).toHaveValue("");
  });

  test("a backwards date range is explained instead of silently showing nothing", async ({ page }) => {
    await openApp(page, "#history");
    await loadSample(page);
    await showHistoryFilters(page);
    await page.getByRole("textbox", { name: "From date" }).fill(daysAgo(1));
    await page.getByRole("textbox", { name: "To date" }).fill(daysAgo(5));
    await expect(page.getByText(/From date is after the To date/)).toBeVisible();
    await expect(page.getByText(/date range is backwards/)).toBeVisible();
  });

  test("text search matches subject or topic, case-insensitively", async ({ page }) => {
    await openApp(page, "#history");
    await loadSample(page);
    await showHistoryFilters(page);
    await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("WAVES");
    await expect(page.getByText(/Showing 2 of 25 sessions/)).toBeVisible();
    await page.getByRole("searchbox", { name: "Search subject or topic" }).fill("chem");
    await expect(page.getByText(/Showing 4 of 25 sessions/)).toBeVisible();
  });
});

test.describe("step 8 - QA-16: weekly goal", () => {
  test("changing the goal moves progress and the goal alert; bad values are refused inline", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Mathematics", minutes: 90, confidence: 4 });
    const goal = region(page, "Weekly goal");
    await expect(goal).toContainText("Goal: 10 h per week");
    await expect(goal).toContainText("15%");
    await expect(goal).toContainText("1 h 30 min of 10 h");
    await expect(region(page, "Alerts")).toContainText("8 hours 30 minutes short of this week's target");

    await goal.getByRole("button", { name: "Change goal" }).click();
    const field = goal.getByRole("textbox", { name: /Weekly goal in hours/ });
    for (const bad of ["0", "abc", "169", "-3"]) {
      await field.fill(bad);
      await goal.getByRole("button", { name: "Save goal" }).click();
      await expect(goal.getByText("Enter hours greater than 0 and at most 168."), `goal ${bad}`).toBeVisible();
    }
    await field.fill("1.5");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(page.getByText("Weekly goal saved: 1 h 30 min per week")).toBeVisible();
    await expect(goal).toContainText("Goal: 1 h 30 min per week");
    await expect(goal).toContainText("100%");
    await expect(goal).toContainText("1 h 30 min of 1 h 30 min");
    await expect(goal).toContainText("Weekly goal reached.");
    await expect(region(page, "Alerts")).toContainText("Weekly goal reached. You logged 1 hour 30 minutes against a goal of 1 hour 30 minutes.");
    await expect(region(page, "Alerts")).not.toContainText("short of this week's target");

    await goal.getByRole("button", { name: "Change goal" }).click();
    await field.fill("3");
    await goal.getByRole("button", { name: "Save goal" }).click();
    await expect(region(page, "Alerts")).toContainText("1 hour 30 minutes short of this week's target");
    await expect(goal).toContainText("50%");
    await expect(goal).toContainText("1 h 30 min of 3 h");
    // The goal persists.
    await page.reload();
    await waitReady(page);
    await expect(region(page, "Weekly goal")).toContainText("Goal: 3 h per week");
  });

  test("the goal-reached alert has no action button; the header New session still works (brief item 8)", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Mathematics", minutes: 700, confidence: 4 });
    const alerts = region(page, "Alerts");
    await expect(alerts).toContainText("Weekly goal reached");
    // Positive alerts carry no call to action (owner brief item 8).
    await expect(alerts.getByRole("button", { name: /New session/ })).toHaveCount(0);
    await page.getByRole("banner").getByRole("button", { name: "New session" }).click();
    await expect(entryDialog(page)).toBeVisible();
    await expect(entryDialog(page).getByRole("combobox", { name: /^Subject/ })).toHaveValue("");
  });
});

test.describe("step 9 - QA-19, QA-20: sample data and Clear all", () => {
  test("sample data is labelled, fills the charts and alerts, and can be removed with a confirmation", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    await expect(page.getByText("Sample", { exact: true }).first()).toBeVisible();
    await expect(region(page, "Last 7 days")).toContainText("9 h");
    await expect(region(page, "Weakest subject")).toContainText("Physics");
    const alerts = region(page, "Alerts");
    await expect(alerts).toContainText("You haven't studied History for 8 days");
    await expect(alerts).toContainText("You haven't studied Chemistry for 5 days");
    await expect(alerts).toContainText("1 hour short of this week's target");
    // The default Bars chart: one row per subject, each a button with its time and share.
    await expect(region(page, "Study time per subject").getByRole("button", { name: /^Physics / }).first()).toBeVisible();

    await gotoView(page, "history");
    await expect(historyRows(page).first().getByText("Sample", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Remove sample data" }).first().click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("25 sessions");
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Showing 25 of 25 sessions")).toBeVisible();
    await page.getByRole("button", { name: "Remove sample data" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove sample data" }).click();
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
  });

  test("loading samples next to real entries asks first and keeps the real entry", async ({ page }) => {
    await openApp(page, "#history");
    await addEntry(page, { subject: "My own subject", minutes: 25, confidence: 3 });
    // Subjects show in Title Case.
    await page.getByRole("button", { name: "Load sample data" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Add sample data?");
    await confirm.getByRole("button", { name: "Add sample data" }).click();
    await expect(page.getByText("Showing 26 of 26 sessions")).toBeVisible();
    await page.getByRole("button", { name: "Remove sample data" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove sample data" }).click();
    await expect(page.getByText("Showing 1 of 1 session")).toBeVisible();
    await expect(historyRows(page).first()).toContainText("My Own Subject");
  });

  test("Clear all data names what it deletes, can be cancelled, and clears everything including after refresh", async ({ page }) => {
    await openApp(page, "#history");
    await addEntry(page, { subject: "Mathematics", minutes: 25, confidence: 3 });
    await page.getByRole("button", { name: "Clear all data" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("This deletes all 1 session saved in this browser");
    await expect(confirm).toContainText("This cannot be undone");
    await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused(); // safe default
    // U1-07: an Escape pressed in the first instant after a dialog opens can be ignored, so press until it closes.
    await expect(async () => {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toBeHidden({ timeout: 1500 });
    }).toPass({ timeout: 10_000 });
    await expect(historyRows(page)).toHaveCount(1);
    await page.getByRole("button", { name: "Clear all data" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Clear all data" }).click();
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    await page.reload();
    await waitReady(page);
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
  });
});

test.describe("step 10 - QA-09, QA-10: the 7-day window edge", () => {
  test("6 days ago counts, 7 days ago does not", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { date: daysAgo(7), subject: "Literature", minutes: 40, confidence: 4 });
    await expect(region(page, "Last 7 days")).toContainText("Nothing logged in this period yet.");
    await expect(region(page, "Last 7 days")).toContainText("0 min");
    await addEntry(page, { date: daysAgo(6), subject: "Mathematics", minutes: 70, confidence: 4 });
    await expect(region(page, "Last 7 days")).toContainText("1 h 10 min");
    await addEntry(page, { date: TODAY, subject: "Physics", minutes: 5, confidence: 4 });
    await expect(region(page, "Last 7 days")).toContainText("1 h 15 min");
  });

  test("with the sample data the seven-day total is 9 h (the 6-day entry in, the 7-day entry out)", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    await expect(region(page, "Last 7 days")).toContainText("9 h");
    await expect(region(page, "Last 7 days")).not.toContainText("9 h 40 min");
  });
});

test.describe("step 11 - QA-17, QA-18: inactivity alert", () => {
  test("3 days shows an alert, 2 days does not, and logging the subject removes it at once", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { date: daysAgo(3), subject: "Chemistry", minutes: 30, confidence: 4 });
    await addEntry(page, { date: daysAgo(2), subject: "Biology", minutes: 30, confidence: 4 });
    const alerts = region(page, "Alerts");
    await expect(alerts).toContainText("You haven't studied Chemistry for 3 days");
    await expect(alerts).not.toContainText("Biology");
    // The alert's action opens the form with that subject filled in.
    await alerts.getByRole("button", { name: "New session for Chemistry" }).click();
    await expect(entryDialog(page).getByRole("combobox", { name: /^Subject/ })).toHaveValue("Chemistry");
    await fillEntry(page, { subject: "Chemistry", minutes: 20, confidence: 4 });
    await entryDialog(page).getByRole("button", { name: "Save session" }).click();
    await expect(entryDialog(page)).toBeHidden();
    await expect(alerts).not.toContainText("Chemistry");
  });

  test("an alert does not hardcode a subject or hours: a made-up subject and a 4-day gap read correctly (D2)", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { date: daysAgo(4), subject: "Astro-Linguistics", minutes: 30, confidence: 4 });
    await expect(region(page, "Alerts")).toContainText("You haven't studied Astro-Linguistics for 4 days");
  });
});

test.describe("step 12 - Phase 2 screens", () => {
  test("Analytics with sample data: window, matrix with named groups, freshness as estimate, trajectory, insights, deep link", async ({ page }) => {
    await openApp(page);
    await loadSample(page);
    await gotoView(page, "analytics");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Analytics");
    await expect(page.getByText(/^Last 30 days: /).first()).toBeVisible();
    await expect(region(page, "Effort vs. confidence")).toContainText("High effort, low confidence");
    await expect(region(page, "Effort vs. confidence")).toContainText("Efficient");
    await region(page, "Effort vs. confidence").getByRole("button", { name: "How the groups are decided" }).click();
    // The popover is portaled outside the region (components/system/floating.tsx), so look on the page.
    await expect(page.getByText("planning aid, not a measure of ability")).toBeVisible();
    // Brief item 8: each insight is shown once. With sample data every takeaway repeats an Insights card, so the strip is hidden on purpose.
    await expect(page.getByRole("region", { name: "Takeaways" })).toHaveCount(0);
    await expect(region(page, "Revision freshness")).toContainText("Estimate only");
    await region(page, "Revision freshness").getByRole("button", { name: "How revision freshness is estimated" }).click();
    await expect(region(page, "Revision freshness")).toContainText("not a measured memory score");
    await expect(region(page, "Confidence trend")).toContainText("Building baseline");
    await expect(region(page, "Confidence trend")).toContainText("Improving");
    const insights = region(page, "Insights");
    await expect(insights.getByRole("article")).toHaveCount(3);
    await expect(insights.getByRole("article").first()).toContainText("Based on");
    // Changing the window updates the sentence.
    await page.getByRole("radiogroup", { name: "Change window" }).getByText("7D").click();
    await expect(page.getByText(/^Last 7 days: /).first()).toBeVisible();
    // Deep link into History with the subject chosen.
    await page.getByRole("link", { name: "Show sessions for Physics in History" }).first().click();
    await waitReady(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("History");
    await expect(page.getByRole("combobox", { name: "Subject" })).toHaveValue("physics");
    await expect(page.getByText(/Showing 7 of 25 sessions/)).toBeVisible();
  });

  test("QA-21 Analytics with sparse data invents no trajectory and no insight", async ({ page }) => {
    await openApp(page);
    await addEntry(page, { subject: "Mathematics", minutes: 30, confidence: 3 });
    await gotoView(page, "analytics");
    const main = page.getByRole("main");
    await expect(main).not.toContainText(/Improving|Declining|Slipping/);
    await expect(region(page, "Insights").getByRole("article")).toHaveCount(0);
    await expect(region(page, "Insights")).toContainText(/Not enough|log more|more sessions|need/i);
    await addEntry(page, { subject: "Mathematics", minutes: 30, confidence: 3 });
    await expect(main).not.toContainText(/Improving|Declining|Slipping/);
    await expect(region(page, "Confidence trend")).toContainText("Building baseline");
  });

  test("Analytics with no data at all is an empty state with a next action", async ({ page }) => {
    await openApp(page, "#analytics");
    await expect(page.getByRole("heading", { name: "No sessions to analyse yet" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add your first session" })).toBeVisible();
  });

  test("QA-29 Focus Timer: start, pause, resume, reset, and Log this session hands a reviewable form over", async ({ page }) => {
    await openApp(page, "#timer");
    await expect(page.getByText("25:00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "45 min" }).click();
    await expect(page.getByRole("button", { name: "45 min" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("combobox", { name: /^Subject/ }).fill("Physics");
    await page.getByRole("textbox", { name: /^Topic/ }).fill("Optics");
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByText("Running", { exact: true })).toBeVisible();
    await page.clock.fastForward(5 * 60_000);
    await expect(page.getByText("05:00", { exact: true })).toBeVisible(); // elapsed
    await expect(page.getByText("40:00", { exact: true })).toBeVisible(); // left
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText("Paused", { exact: true })).toBeVisible();
    await page.clock.fastForward(10 * 60_000); // paused: nothing counts
    await expect(page.getByText("05:00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Resume" }).click();
    await page.clock.fastForward(60_000);
    await expect(page.getByText("06:00", { exact: true })).toBeVisible();
    // Reset asks first because time would be lost.
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Reset the timer?");
    await page.getByRole("alertdialog").getByRole("button", { name: "Keep timer" }).click();
    await expect(page.getByText("06:00", { exact: true })).toBeVisible();
    // Stop and review -> Log this session.
    await page.getByRole("button", { name: "Stop and review" }).click();
    await expect(page.getByRole("heading", { name: "Session summary" })).toBeVisible();
    await expect(page.getByText(/You stopped early\. You focused for 6 min/)).toBeVisible();
    await page.getByRole("main").getByRole("button", { name: "Log this session" }).click();
    const dlg = entryDialog(page);
    await expect(dlg.getByRole("combobox", { name: /^Subject/ })).toHaveValue("Physics");
    await expect(dlg.getByRole("textbox", { name: /^Topic/ })).toHaveValue("Optics");
    await expect(dlg.getByRole("textbox", { name: /^Minutes/ })).toHaveValue("6");
    await expect(dlg.getByRole("textbox", { name: /^Date/ })).toHaveValue(TODAY);
    for (const radio of await dlg.getByRole("radio").all()) await expect(radio).not.toBeChecked(); // student must choose
    await expect(page.getByText(/^Saved:/)).toHaveCount(0); // nothing saved silently
    await dlg.getByRole("button", { name: "Cancel" }).click();
    await gotoView(page, "history");
    await expect(page.getByRole("heading", { name: "No sessions yet" })).toBeVisible();
    // Finally, reset with nothing to lose... after a handed-off session the timer can be reset.
    await gotoView(page, "timer");
    await expect(page.getByRole("heading", { name: "Session summary" })).toBeVisible();
  });

  test("QA-28 stopping before one minute offers no Log this session", async ({ page }) => {
    await openApp(page, "#timer");
    await page.getByRole("button", { name: "Start" }).click();
    await page.clock.fastForward(30_000);
    await page.getByRole("button", { name: "Stop and review" }).click();
    await expect(page.getByText(/Less than a minute was timed, so there is nothing to log/)).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "Log this session" })).toHaveCount(0);
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("25:00", { exact: true }).first()).toBeVisible();
  });

  test("a timer that runs to the end finishes on its own and still waits for the student to log", async ({ page }) => {
    await openApp(page, "#timer");
    await page.getByRole("button", { name: "Start" }).click();
    await page.clock.fastForward(25 * 60_000 + 2000);
    await expect(page.getByText("Finished", { exact: true })).toBeVisible();
    await expect(page.getByText(/Time is up\. You focused for 25 min/)).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "Log this session" })).toBeVisible();
    await expect(page.getByText(/^Saved:/)).toHaveCount(0);
  });

  test("a custom length is validated inline and a running timer survives a refresh", async ({ page }) => {
    await openApp(page, "#timer");
    const custom = page.getByRole("textbox", { name: /^Custom length/ });
    await custom.fill("0");
    await expect(page.getByText(/Enter .*1 and 240|between 1 and 240|1 to 240/).first()).toBeVisible();
    await custom.fill("50");
    await expect(page.getByText("50:00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Start" }).click();
    await page.clock.fastForward(60_000);
    await page.reload();
    await waitReady(page);
    await expect(page.getByText("Running", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  });

  test("Exam countdown: future date, today, past date; optional and removable", async ({ page }) => {
    await openApp(page);
    const exam = region(page, "Exam");
    await expect(exam).toContainText("No exam is set. This is optional.");
    async function setExam(date: string, name = "Final physics exam") {
      const button = exam.getByRole("button", { name: /Add an exam date|Edit exam/ });
      await button.click();
      const dlg = page.getByRole("dialog", { name: /exam$/i });
      await dlg.getByRole("textbox", { name: /^Exam name/ }).fill(name);
      await dlg.getByRole("textbox", { name: /^Exam date/ }).fill(date);
      await dlg.getByRole("button", { name: "Save exam" }).click();
      await expect(dlg).toBeHidden();
    }
    // Validation: a name is required.
    await exam.getByRole("button", { name: "Add an exam date" }).click();
    const dlg = page.getByRole("dialog", { name: "Add an exam" });
    await dlg.getByRole("button", { name: "Save exam" }).click();
    await expect(dlg.getByText("Enter a name for the exam.")).toBeVisible();
    await dlg.getByRole("button", { name: "Cancel" }).click();

    await setExam(daysAhead(10));
    await expect(exam).toContainText("Final physics exam");
    await expect(exam).toContainText("10 days left");
    await setExam(daysAhead(1));
    await expect(exam).toContainText("1 day left");
    await setExam(TODAY);
    await expect(exam).toContainText("Today");
    await setExam(daysAgo(3));
    await expect(exam).toContainText("Passed");
    await expect(exam).toContainText("3 days ago");
    await exam.getByRole("button", { name: "Remove exam" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Your study sessions are not changed");
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove exam" }).click();
    await expect(exam).toContainText("No exam is set");
  });

  test("view changes by hash: a pasted or odd hash falls back to the workspace and Back works", async ({ page }) => {
    await openApp(page, "#nope");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Study workspace");
    await gotoView(page, "history");
    await gotoView(page, "analytics");
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("History");
    await page.goto("/#__proto__");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Study workspace");
  });
});

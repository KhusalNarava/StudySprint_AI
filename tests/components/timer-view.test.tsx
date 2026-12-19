import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { StudyProvider } from "@/components/providers/study-provider";
import { StudyApp } from "@/components/providers/study-app";
import { TimerView } from "@/components/timer/timer-view";
import { ToastProvider } from "@/components/ui/toast";
import { loadState } from "@/lib/storage";
import { TIMER_STORAGE_KEY } from "@/lib/timer";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, seedSessions, storedSessions } from "./provider-test-utils";

// Only the interval and the date are faked. Real timeouts keep Testing Library's own waiting working.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0));
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = "#timer";
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function renderTimer() {
  const view = render(<StudyApp now={() => new Date()} />);
  await screen.findByRole("heading", { level: 1, name: "Focus timer" });
  await screen.findByRole("button", { name: "Start" });
  return view;
}

// The page's own buttons. The completion message also offers "Log this session", outside <main>.
const page = () => within(screen.getByRole("main"));
const click = (name: string | RegExp) => fireEvent.click(page().getByRole("button", { name }));
const timeLeft = () => screen.getByText("Time left").nextElementSibling?.textContent;
const elapsedText = () => screen.getByText("Elapsed").nextElementSibling?.textContent;

describe("setup", () => {
  it("shows the three presets, 25 min chosen by default, and a custom field", async () => {
    await renderTimer();
    expect(screen.getByRole("button", { name: "25 min" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "45 min" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "60 min" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByLabelText(/Custom length/)).toBeInTheDocument();
    expect(timeLeft()).toBe("25:00");
    expect(screen.getByRole("progressbar", { name: "Progress" })).toHaveAttribute("aria-valuetext", "00:00 of 25:00");
    expect(screen.getByText(/measures real time that has passed/)).toBeInTheDocument();
  });

  it("offers a 15 minute chip and drains the ring as time passes", async () => {
    await renderTimer();
    click("15 min");
    expect(timeLeft()).toBe("15:00");
    const ring = screen.getByRole("progressbar", { name: "Progress" });
    // Circles: track, soft tint, crisp arc. The arc starts full (offset 0) and drains.
    const arc = () => ring.querySelectorAll("circle")[2].getAttribute("stroke-dashoffset");
    expect(arc()).toBe("0");
    click("Start");
    advance(3 * 60_000);
    expect(arc()).toBe("20");
    expect(ring).toHaveAttribute("aria-valuetext", "03:00 of 15:00");
  });

  it("changes the length with a preset", async () => {
    await renderTimer();
    click("45 min");
    expect(timeLeft()).toBe("45:00");
    expect(screen.getByRole("button", { name: "45 min" })).toHaveAttribute("aria-pressed", "true");
  });

  it.each([
    ["0", /Enter at least 1 minute/],
    ["241", /longest timer is 240/],
    ["45.5", /Use whole minutes/],
    ["abc", /Use digits only/],
  ])("refuses custom length %j with a message next to the field", async (text, message) => {
    const user = userEvent.setup();
    await renderTimer();
    const field = screen.getByLabelText(/Custom length/);
    await user.type(field, text);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(message)).toBeInTheDocument();
    // The length did not change, and Start refuses to run with a bad length.
    expect(timeLeft()).toBe("25:00");
    click("Start");
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(0);
    expect(field).toHaveFocus();
  });

  it("accepts a valid custom length and saves it", async () => {
    const user = userEvent.setup();
    await renderTimer();
    await user.type(screen.getByLabelText(/Custom length/), "50");
    expect(timeLeft()).toBe("50:00");
    expect(loadState().state.focusTimer.presetMinutes).toBe(25); // typing alone saves nothing
    await user.tab();
    expect(screen.getByRole("button", { name: "25 min" })).toHaveAttribute("aria-pressed", "false");
    expect(loadState().state.focusTimer.presetMinutes).toBe(50);
  });
});

describe("start, pause, resume and reset", () => {
  it("runs from timestamps and does not count time while paused", async () => {
    await renderTimer();
    click("Start");
    expect(screen.getByText("Running")).toBeInTheDocument();
    advance(3000);
    expect(timeLeft()).toBe("24:57");
    expect(elapsedText()).toBe("00:03");

    click("Pause");
    expect(screen.getByText("Paused")).toBeInTheDocument();
    advance(60_000);
    expect(timeLeft()).toBe("24:57");
    expect(vi.getTimerCount()).toBe(0);

    click("Resume");
    advance(2000);
    click("Pause");
    expect(elapsedText()).toBe("00:05");

    click("Reset"); // under a minute: nothing worth asking about
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(timeLeft()).toBe("25:00");
    expect(elapsedText()).toBe("00:00");
  });

  it("keeps keyboard focus on the main button while its job changes", async () => {
    await renderTimer();
    const main = screen.getByRole("button", { name: "Start" });
    main.focus();
    fireEvent.click(main);
    expect(screen.getByRole("button", { name: "Pause" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Resume" })).toHaveFocus();
  });

  it("asks before discarding a minute or more, and keeps the timer on Keep timer", async () => {
    await renderTimer();
    click("Start");
    advance(120_000);
    click("Reset");
    const dialog = within(screen.getByRole("alertdialog", { name: "Reset the timer?" }));
    expect(dialog.getByText(/2 min you timed is not saved anywhere yet/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Keep timer" }));
    expect(screen.getByText("Running")).toBeInTheDocument();

    click("Reset");
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Reset and discard" }));
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(timeLeft()).toBe("25:00");
  });

  it("locks the length while a timer is running", async () => {
    await renderTimer();
    click("Start");
    expect(screen.queryByRole("button", { name: "45 min" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Custom length/)).not.toBeInTheDocument();
    expect(screen.getByText("25 min")).toBeInTheDocument();
  });
});

describe("real elapsed time", () => {
  it("shows the right time after the clock jumps without any tick, once the tab is visible again", async () => {
    await renderTimer();
    click("Start");
    // Pretend the tab slept: the system clock moves 10 minutes and no interval ran.
    vi.setSystemTime(Date.now() + 10 * 60_000);
    expect(elapsedText()).toBe("00:00");
    fireEvent(document, new Event("visibilitychange"));
    expect(elapsedText()).toBe("10:00");
    expect(timeLeft()).toBe("15:00");
  });

  it("shows the right time at the next tick after a jump", async () => {
    await renderTimer();
    click("Start");
    vi.setSystemTime(Date.now() + 7 * 60_000 + 3000);
    advance(250);
    expect(elapsedText()).toBe("07:03");
  });

  it("does not run any timer while idle, and clears the interval on unmount", async () => {
    const view = await renderTimer();
    expect(vi.getTimerCount()).toBe(0);
    click("Start");
    expect(vi.getTimerCount()).toBe(1);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    // Nothing is listening for visibility any more.
    expect(() => fireEvent(document, new Event("visibilitychange"))).not.toThrow();
  });

  it("keeps a running timer across a refresh in the same tab", async () => {
    const first = await renderTimer();
    click("Start");
    advance(5000);
    first.unmount();
    vi.setSystemTime(Date.now() + 20_000); // time passes while the view is closed

    render(<StudyApp now={() => new Date()} />);
    await screen.findByRole("button", { name: "Pause" });
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(elapsedText()).toBe("00:25");
  });

  it("ignores a corrupt stored timer", async () => {
    window.sessionStorage.setItem(TIMER_STORAGE_KEY, '{"__proto__":{"phase":"running"},"phase":"running"}');
    await renderTimer();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(timeLeft()).toBe("25:00");
  });
});

describe("announcements", () => {
  it("speaks when the state changes and never once per second", async () => {
    await renderTimer();
    click("Start");
    const status = screen.getByText("Timer started.");
    const changes = vi.fn();
    const observer = new MutationObserver(changes);
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    advance(30_000);
    expect(status).toHaveTextContent("Timer started.");
    expect(observer.takeRecords()).toHaveLength(0);
    expect(changes).not.toHaveBeenCalled();
    observer.disconnect();

    click("Pause");
    expect(screen.getByText("Timer paused.")).toBeInTheDocument();
    click("Resume");
    expect(screen.getByText("Timer resumed.")).toBeInTheDocument();
  });
});

describe("finishing and logging", () => {
  async function finishOneMinuteTimer(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText(/^Subject/), "Physics");
    await user.type(screen.getByLabelText(/^Topic/), "Optics");
    await user.type(screen.getByLabelText(/Custom length/), "1");
    click("Start");
    advance(60_000);
  }

  it("on completion offers Log this session, opens the form prefilled, and saves only after the student submits", async () => {
    const user = userEvent.setup();
    await renderTimer();
    await finishOneMinuteTimer(user);

    expect(screen.getByText("Finished")).toBeInTheDocument();
    expect(screen.getByText("Time is up. You focused for 1 min.")).toBeInTheDocument();
    expect(screen.getByText("Finished. You focused for 1 min.")).toBeInTheDocument(); // announcement
    expect(vi.getTimerCount()).toBe(0);
    expect(storedSessions()).toHaveLength(0);

    click("Log this session");
    const form = within(await screen.findByRole("dialog", { name: "New study session" }));
    expect(form.getByLabelText(/^Subject/)).toHaveValue("Physics");
    expect(form.getByLabelText(/^Topic/)).toHaveValue("Optics");
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("1");
    expect(form.getByLabelText(/^Date/)).toHaveValue(TODAY);
    // Opening the form created nothing.
    expect(storedSessions()).toHaveLength(0);

    await user.click(form.getByRole("radio", { name: "4" }));
    await user.click(form.getByRole("button", { name: "Save session" }));
    expect(storedSessions()).toHaveLength(1);
    expect(storedSessions()[0]).toMatchObject({ subject: "Physics", topic: "Optics", minutes: 1, date: TODAY, selfReportedConfidence: 4 });
  });

  it("when time runs out the message offers Log this session, with the same prefilled handoff", async () => {
    const user = userEvent.setup();
    await renderTimer();
    await finishOneMinuteTimer(user);
    expect(await screen.findByText("Time is up")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Log this session" });
    // One in the page, one in the message (outside <main>).
    expect(buttons).toHaveLength(2);
    const inPage = page().getAllByRole("button", { name: "Log this session" });
    const inMessage = buttons.find((button) => !inPage.includes(button));
    await user.click(inMessage!);
    const form = within(await screen.findByRole("dialog", { name: "New study session" }));
    expect(form.getByLabelText(/^Subject/)).toHaveValue("Physics");
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("1");
    expect(storedSessions()).toHaveLength(0);
  });

  it("a timer stopped early shows no completion message", async () => {
    await renderTimer();
    click("Start");
    advance(90_000);
    click("Stop and review");
    expect(screen.queryByText("Time is up")).not.toBeInTheDocument();
  });

  it("a finished 15 minute chip timer hands 15 minutes to the log form", async () => {
    const user = userEvent.setup();
    await renderTimer();
    await user.type(screen.getByLabelText(/^Subject/), "Physics");
    click("15 min");
    click("Start");
    advance(15 * 60_000);
    click("Log this session");
    const form = within(await screen.findByRole("dialog", { name: "New study session" }));
    expect(form.getByLabelText(/^Minutes studied/)).toHaveValue("15");
  });

  it("keeps the timer after the form opens and after it is cancelled", async () => {
    const user = userEvent.setup();
    await renderTimer();
    await finishOneMinuteTimer(user);
    click("Log this session");
    const form = within(await screen.findByRole("dialog", { name: "New study session" }));
    await user.click(form.getByRole("button", { name: "Cancel" }));
    expect(storedSessions()).toHaveLength(0);
    expect(screen.getByText("Finished")).toBeInTheDocument();
    expect(page().getByRole("button", { name: "Log this session" })).toBeInTheDocument();
    expect(screen.getByText(/The entry form opened with these details/)).toBeInTheDocument();
    // Already handed over, so Reset does not ask.
    click("Reset");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
  });

  it("stopping early at 90 seconds offers a log of 2 minutes (rounded)", async () => {
    await renderTimer();
    click("Start");
    advance(90_000);
    click("Stop and review");
    expect(screen.getByText("You stopped early. You focused for 1 min 30 s of 25 min.")).toBeInTheDocument();
    click("Log this session");
    expect(await screen.findByLabelText(/^Minutes studied/)).toHaveValue("2");
  });

  it("stopping under one minute says so and offers no Log button", async () => {
    await renderTimer();
    click("Start");
    advance(59_000);
    click("Stop and review");
    expect(screen.getByText(/Less than a minute was timed, so there is nothing to log/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Log this session/ })).not.toBeInTheDocument();
    expect(storedSessions()).toHaveLength(0);
    // The one main button becomes Reset, and it needs no confirmation.
    click("Reset");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
  });

  it("stopping while paused keeps the banked time", async () => {
    await renderTimer();
    click("Start");
    advance(61_000);
    click("Pause");
    advance(10 * 60_000);
    click("Stop and review");
    expect(screen.getByText(/You focused for 1 min 1 s of 25 min/)).toBeInTheDocument();
  });

  it("never calls window.alert", async () => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    await renderTimer();
    await finishOneMinuteTimer(user);
    click("Log this session");
    await screen.findByRole("dialog", { name: "New study session" });
    expect(alert).not.toHaveBeenCalled();
  });
});

describe("remembered choices", () => {
  it("saves length, subject and topic, and shows them on the next visit", async () => {
    const user = userEvent.setup();
    const first = await renderTimer();
    click("45 min");
    await user.type(screen.getByLabelText(/^Subject/), "Chemistry");
    await user.type(screen.getByLabelText(/^Topic/), "Acids");
    await user.tab(); // leaving the field saves it
    expect(loadState().state.focusTimer).toMatchObject({ presetMinutes: 45, selectedSubject: "Chemistry", selectedTopic: "Acids" });
    first.unmount();

    await renderTimer();
    expect(timeLeft()).toBe("45:00");
    expect(screen.getByLabelText(/^Subject/)).toHaveValue("Chemistry");
    expect(screen.getByLabelText(/^Topic/)).toHaveValue("Acids");
  });

  it("suggests subjects from saved entries", async () => {
    seedSessions([makeSession({ subject: "Biology" })]);
    await renderTimer();
    const list = screen.getByLabelText(/^Subject/).getAttribute("list");
    expect(list).toBeTruthy();
    const options = document.getElementById(list ?? "")?.querySelectorAll("option");
    expect([...(options ?? [])].map((option) => option.getAttribute("value"))).toEqual(["Biology"]);
  });
});

describe("before saved data is loaded", () => {
  it("shows a calm skeleton and no timer numbers", () => {
    const html = renderToString(
      <ToastProvider>
        <StudyProvider now={() => new Date()}>
          <EntryDialogProvider>
            <TimerView />
          </EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>,
    );
    expect(html).toContain("Loading the focus timer");
    expect(html).not.toContain("Start");
    expect(html).not.toContain("25:00");
  });
});

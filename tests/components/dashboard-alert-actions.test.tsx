import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALERT_ACTION_HANDLERS } from "@/components/dashboard/alert-actions";
import { makeSession } from "../helpers";
import "./_cleanup";
import { TODAY, renderWorkspace, seed } from "./dashboard-utils";

// Phase 3 will return real extra actions from this hook. Here it returns two actions for every
// alert: `ask_coach` (no handler registered) and `fix_in_plan` (a handler is registered in one test).
vi.mock("@/components/dashboard/alert-actions", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/components/dashboard/alert-actions")>();
  return {
    ...original,
    useAlertActionExtensions: () => () => [
      { id: "ask_coach" as const, label: "Ask the coach" },
      { id: "fix_in_plan" as const, label: "Fix in plan" },
    ],
  };
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  delete ALERT_ACTION_HANDLERS.fix_in_plan;
  vi.restoreAllMocks();
});

describe("Alert action registry (Phase 3 hook)", () => {
  it("renders nothing for an action id that has no handler", async () => {
    seed({ sessions: [makeSession({ subject: "Zorblax", date: TODAY, minutes: 30, selfReportedConfidence: 4 })] });
    await renderWorkspace();
    const alerts = within(screen.getByRole("region", { name: "Alerts" }));
    expect(alerts.getAllByRole("button", { name: /^Log a session/ }).length).toBeGreaterThan(0);
    expect(alerts.queryByRole("button", { name: /Ask the coach/ })).not.toBeInTheDocument();
    expect(alerts.queryByRole("button", { name: /Fix in plan/ })).not.toBeInTheDocument();
  });

  it("shows an extension action as soon as a handler is registered for its id", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    ALERT_ACTION_HANDLERS.fix_in_plan = handler;
    seed({ sessions: [makeSession({ subject: "Zorblax", date: TODAY, minutes: 30, selfReportedConfidence: 4 })] });
    await renderWorkspace();
    const button = screen.getAllByRole("button", { name: /Fix in plan/ })[0];
    await user.click(button);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /Ask the coach/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

import { act, render as renderRaw, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EntryDialogProvider } from "@/components/entry/entry-dialog";
import { StudyProvider } from "@/components/providers/study-provider";
import { AppShell } from "@/components/shell/app-shell";
import { resolveViewId } from "@/components/shell/views";
import { ToastProvider } from "@/components/ui/toast";
import "./_cleanup";

// The History view reads saved data, so the shell now runs inside the app providers.
function render(ui: ReactElement) {
  return renderRaw(ui, {
    wrapper: ({ children }) => (
      <ToastProvider>
        <StudyProvider>
          <EntryDialogProvider>{children}</EntryDialogProvider>
        </StudyProvider>
      </ToastProvider>
    ),
  });
}

beforeEach(() => {
  window.location.hash = "";
});

describe("AppShell", () => {
  it("renders the landmarks and exactly the five destinations", () => {
    render(<AppShell />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main" });
    const labels = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(labels).toEqual(["Workspace", "History", "Analytics", "Coach", "Focus Timer"]);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toBeInTheDocument();
  });

  it("has no Plan or Voice destination (the coach has its own Coach screen)", () => {
    render(<AppShell />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).queryByText(/plan|voice/i)).toBeNull();
  });

  it("opens on the workspace with an honest empty state and no fake numbers", () => {
    render(<AppShell />);
    expect(screen.getByRole("heading", { level: 1, name: "Study workspace" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Today" })).toBeInTheDocument();
    expect(screen.getByText("0 of 1 subject today")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  });

  it("switches view on click and keeps the hash in sync", async () => {
    const user = userEvent.setup();
    render(<AppShell />);
    await user.click(screen.getByRole("link", { name: "History" }));
    expect(window.location.hash).toBe("#history");
    expect(await screen.findByRole("heading", { level: 1, name: "History" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Workspace" })).not.toHaveAttribute("aria-current");
  });

  it("follows the hash when it changes from outside (refresh, back button)", async () => {
    render(<AppShell />);
    await act(async () => {
      window.location.hash = "#analytics";
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("heading", { level: 1, name: "Analytics" })).toBeInTheDocument();
  });

  it("falls back to the workspace for an unknown hash", async () => {
    render(<AppShell />);
    await act(async () => {
      window.location.hash = "#__proto__";
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole("heading", { level: 1, name: "Study workspace" })).toBeInTheDocument();
    expect(resolveViewId("#constructor")).toBe("workspace");
    expect(resolveViewId("#timer")).toBe("timer");
    expect(resolveViewId("")).toBe("workspace");
  });

  it("renders the Log a session button only when onAddEntry is given", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<AppShell />);
    // The header button is the one under test; the Today card in the page has its own.
    expect(within(screen.getByRole("banner")).queryByRole("button", { name: /log a session/i })).toBeNull();
    unmount();

    const onAddEntry = vi.fn();
    render(<AppShell onAddEntry={onAddEntry} />);
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: /log a session/i }));
    expect(onAddEntry).toHaveBeenCalledTimes(1);
  });
});

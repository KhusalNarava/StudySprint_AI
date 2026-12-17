import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AlertCard } from "@/components/ui/alert-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { EmptyState } from "@/components/ui/empty-state";
import "./_cleanup";

describe("ProgressBar", () => {
  it("exposes value text and clamps out-of-range values", () => {
    render(<ProgressBar label="Weekly goal" value={150} max={100} valueText="10 h of 10 h" />);
    const bar = screen.getByRole("progressbar", { name: "Weekly goal" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuetext", "10 h of 10 h");
  });
});

describe("AlertCard", () => {
  it("renders no action area when there are no actions", () => {
    const { container, rerender } = render(<AlertCard title="Chemistry">No sessions in 4 days.</AlertCard>);
    expect(screen.queryByRole("button")).toBeNull();
    const withoutActions = container.innerHTML;
    rerender(<AlertCard title="Chemistry" actions={[]}>No sessions in 4 days.</AlertCard>);
    expect(container.innerHTML).toBe(withoutActions);
    rerender(<AlertCard title="Chemistry" actions={false}>No sessions in 4 days.</AlertCard>);
    expect(container.innerHTML).toBe(withoutActions);
  });

  it("renders a provided action node", () => {
    render(
      <AlertCard title="Chemistry" actions={<button type="button">Log a session</button>}>
        No sessions in 4 days.
      </AlertCard>,
    );
    expect(screen.getByRole("button", { name: "Log a session" })).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("renders a heading and no action wrapper when action is missing", () => {
    render(<EmptyState title="No sessions yet" description="Log your first session." />);
    expect(screen.getByRole("heading", { level: 2, name: "No sessions yet" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

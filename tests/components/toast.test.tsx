import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "@/components/ui/toast";
import "./_cleanup";

function Trigger({
  onUndo,
  duration,
}: {
  onUndo: () => void;
  duration?: number;
}) {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        toast({
          title: "Entry deleted",
          description: "Chemistry, 45 minutes.",
          duration,
          action: { label: "Undo", onAction: onUndo },
        })
      }
    >
      Delete
    </button>
  );
}

function setup(onUndo: () => void, duration?: number) {
  return render(
    <ToastProvider>
      <Trigger onUndo={onUndo} duration={duration} />
    </ToastProvider>,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Toast", () => {
  it("calls the Undo handler once and closes", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    setup(onUndo, 8000);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Entry deleted")).toBeNull();
  });

  it("stays for the duration prop and then closes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    setup(vi.fn(), 8000);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText("Entry deleted")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(7500);
    });
    expect(screen.getByText("Entry deleted")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("Entry deleted")).toBeNull();
  });
});

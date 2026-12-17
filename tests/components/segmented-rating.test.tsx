import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SegmentedRating } from "@/components/ui/segmented-rating";
import "./_cleanup";

function Harness() {
  const [value, setValue] = useState<number | null>(null);
  return <SegmentedRating value={value} onValueChange={setValue} />;
}

describe("SegmentedRating", () => {
  it("is labelled and has nothing selected by default", () => {
    render(<Harness />);
    expect(
      screen.getByRole("radiogroup", { name: "Confidence, 1 low to 5 high" }),
    ).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    for (const radio of radios) expect(radio).not.toBeChecked();
  });

  it("selects with the keyboard", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    expect(screen.getByRole("radio", { name: "1" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("radio", { name: "4" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2" })).not.toBeChecked();
  });

  it("selects with a click", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("radio", { name: "5" }));
    expect(screen.getByRole("radio", { name: "5" })).toBeChecked();
  });
});

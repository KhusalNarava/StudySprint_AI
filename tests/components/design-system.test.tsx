import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { CountUp } from "@/components/system/motion";
import { InfoPopover } from "@/components/system/info-popover";
import { SectionCard } from "@/components/system/section-card";
import { SOUND_PREF_KEY, isSoundEnabled, setSoundEnabled, useSoundEnabled } from "@/components/system/sound-pref";
import { normaliseSubjectKey, subjectColor, subjectColorIndex } from "@/components/system/subject-color";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented-control";
import "./_cleanup";

beforeEach(() => window.localStorage.clear());

describe("sound preference", () => {
  function Toggle() {
    const [enabled, setEnabled] = useSoundEnabled();
    return (
      <button aria-pressed={enabled} onClick={() => setEnabled(!enabled)}>
        Sound effects
      </button>
    );
  }

  it("is on by default, persists in its own key and survives a remount", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Toggle />);
    const button = screen.getByRole("button", { name: "Sound effects" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    await user.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_PREF_KEY)).toBe("off");
    expect(isSoundEnabled()).toBe(false);
    unmount();
    render(<Toggle />);
    expect(screen.getByRole("button", { name: "Sound effects" })).toHaveAttribute("aria-pressed", "false");
    act(() => setSoundEnabled(true));
    expect(screen.getByRole("button", { name: "Sound effects" })).toHaveAttribute("aria-pressed", "true");
  });

  it("does not touch the study store", async () => {
    setSoundEnabled(false);
    expect(Object.keys(window.localStorage)).toEqual([SOUND_PREF_KEY]);
  });
});

describe("subject colours", () => {
  it("are stable for the same normalised name and stay in 1 to 8", () => {
    expect(normaliseSubjectKey("  Organic   Chemistry ")).toBe("organic chemistry");
    expect(subjectColorIndex("science")).toBe(subjectColorIndex(" SCIENCE "));
    for (const name of ["Maths", "Physics", "Biology", "History", "Art", "", "日本語"]) {
      const index = subjectColorIndex(name);
      expect(index).toBeGreaterThanOrEqual(1);
      expect(index).toBeLessThanOrEqual(8);
    }
    expect(subjectColor("Physics")).toMatch(/^var\(--subject-[1-8]\)$/);
  });
});

describe("SegmentedControl", () => {
  it("is a radio group that changes the value with a click and the arrow keys", async () => {
    const user = userEvent.setup();
    function Demo() {
      const [value, setValue] = useState<"bars" | "donut" | "trend">("bars");
      return (
        <>
          <SegmentedControl
            aria-label="Chart type"
            value={value}
            onValueChange={setValue}
            options={[
              { value: "bars", label: "Bars" },
              { value: "donut", label: "Donut" },
              { value: "trend", label: "Daily" },
            ]}
          />
          <output>{value}</output>
        </>
      );
    }
    render(<Demo />);
    const group = screen.getByRole("radiogroup", { name: "Chart type" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Bars" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Donut" }));
    expect(screen.getByRole("status")).toHaveTextContent("donut");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Daily" })).toBeChecked();
  });
});

describe("Checkbox", () => {
  it("toggles through its label", async () => {
    const user = userEvent.setup();
    function Demo() {
      const [checked, setChecked] = useState(false);
      return <Checkbox label="Chapter done" checked={checked} onChange={(e) => setChecked(e.target.checked)} />;
    }
    render(<Demo />);
    await user.click(screen.getByText("Chapter done"));
    expect(screen.getByRole("checkbox", { name: "Chapter done" })).toBeChecked();
  });
});

describe("SectionCard and InfoPopover", () => {
  it("labels the section by its title and opens the how-it-is-calculated note, Escape closes it", async () => {
    const user = userEvent.setup();
    render(
      <SectionCard title="Weekly goal" headline="You are 2 h ahead of last week." info="Sum of minutes this week.">
        <p>content</p>
      </SectionCard>,
    );
    expect(screen.getByRole("region", { name: "Weekly goal" })).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "How this is calculated" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("note")).toHaveTextContent("Sum of minutes this week.");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("note")).toBeNull();
    expect(button).toHaveFocus();
  });

  it("InfoPopover closes on a click outside", async () => {
    const user = userEvent.setup();
    render(
      <>
        <InfoPopover label="How streaks work">Days in a row.</InfoPopover>
        <p>outside</p>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "How streaks work" }));
    expect(screen.getByRole("note")).toBeInTheDocument();
    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("note")).toBeNull();
  });
});

describe("CountUp", () => {
  it("puts the true value in the DOM from the first render", () => {
    render(<CountUp value={42} format={(n) => `${Math.round(n)} min`} />);
    expect(screen.getByText("42 min")).toBeInTheDocument();
  });
});

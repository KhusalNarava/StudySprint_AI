import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Field } from "@/components/ui/field";
import { TextInput } from "@/components/ui/input";
import "./_cleanup";

describe("Field", () => {
  it("shows the error text and links it to the control", () => {
    render(
      <Field label="Subject" requirement="required" error="Enter a subject.">
        <TextInput />
      </Field>,
    );
    const input = screen.getByLabelText(/subject/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy ?? "")).toHaveTextContent("Enter a subject.");
  });

  it("links both the hint and the error, and is valid when there is no error", () => {
    const { rerender } = render(
      <Field label="Minutes" hint="Whole minutes, 1 to 1440." error="Too long.">
        <TextInput />
      </Field>,
    );
    const input = screen.getByLabelText("Minutes");
    const ids = (input.getAttribute("aria-describedby") ?? "").split(" ");
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0])).toHaveTextContent("Whole minutes");
    expect(document.getElementById(ids[1])).toHaveTextContent("Too long.");

    rerender(
      <Field label="Minutes" hint="Whole minutes, 1 to 1440.">
        <TextInput />
      </Field>,
    );
    expect(screen.getByLabelText("Minutes")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Too long.")).toBeNull();
  });
});

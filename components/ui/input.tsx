"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";
import { useFieldControl } from "./field";

// Five states: rest, hover (lighter fill), focus-visible (accent border + the global ring, which settles in
// with the focus-in keyframe), invalid (one danger ring), disabled (50%).
export const controlClasses =
  "block min-h-10 w-full min-w-0 rounded-md border border-line-strong bg-surface-2 px-3 py-2 text-base text-ink shadow-card " +
  "placeholder:text-ink-subtle " +
  "hover:border-ink-subtle hover:bg-surface-3 focus-visible:border-accent focus-visible:bg-surface-2 " +
  "pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-danger " +
  // An invalid field shows one danger ring. Focus thickens it in the same colour instead of adding a purple one.
  "aria-[invalid=true]:focus-visible:outline-danger aria-[invalid=true]:focus-visible:outline-offset-0 " +
  "aria-[invalid=true]:focus-within:outline-danger aria-[invalid=true]:focus-within:outline-offset-0";

type InputProps = ComponentPropsWithRef<"input">;

function useControlProps(props: InputProps): InputProps {
  const field = useFieldControl();
  return {
    ...field,
    ...props,
    "aria-describedby":
      [field["aria-describedby"], props["aria-describedby"]]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}

/** Single-line text. Pair with Field for a label, hint and error. */
export function TextInput({ className, type = "text", ...rest }: InputProps) {
  const props = useControlProps(rest);
  return (
    <input type={type} className={cn(controlClasses, className)} {...props} />
  );
}

/**
 * Number entry as text with a numeric keyboard. The value is a string so the app can show
 * its own validation message for "", "abc", "1e3" or a decimal. Use inputMode="decimal"
 * for hours, "numeric" (default) for whole minutes.
 */
export function NumberInput({
  className,
  inputMode = "numeric",
  ...rest
}: Omit<InputProps, "type">) {
  const props = useControlProps(rest);
  return (
    <input
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      className={cn(
        controlClasses,
        "tnum",
        // Chrome puts focus on a part inside the date field, so :focus-visible on the field itself is not enough.
        "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring",
        className,
      )}
      {...props}
    />
  );
}

/** Native date picker. The value is "YYYY-MM-DD" (parse it with numbers, never new Date(string)). */
export function DateInput({
  className,
  ...rest
}: Omit<InputProps, "type">) {
  const props = useControlProps(rest);
  return (
    <input
      type="date"
      className={cn(
        controlClasses,
        "tnum",
        // Chrome puts focus on a part inside the date field, so :focus-visible on the field itself is not enough.
        "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring",
        className,
      )}
      {...props}
    />
  );
}

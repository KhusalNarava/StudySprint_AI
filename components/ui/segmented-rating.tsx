"use client";

import { AlertCircle } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "./cn";

export const CONFIDENCE_LEGEND = "Confidence, 1 low to 5 high";
const STEPS = [1, 2, 3, 4, 5] as const;

export interface SegmentedRatingProps {
  /** The chosen rating, or null for none. There is no default: pass null until the student picks. */
  value: number | null;
  onValueChange: (value: number) => void;
  /** Visible group label. */
  label?: ReactNode;
  /** Error text, linked to the group with aria-describedby. */
  error?: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  /** Radio group name. Generated when omitted. */
  name?: string;
  className?: string;
}

/**
 * A 1 to 5 rating as native radio buttons. Nothing is pre-selected.
 * Keyboard: Tab moves into the group, arrow keys change the choice.
 */
export function SegmentedRating({
  value,
  onValueChange,
  label = CONFIDENCE_LEGEND,
  error,
  hint,
  required,
  disabled,
  name,
  className,
}: SegmentedRatingProps) {
  const uid = useId();
  const groupName = name ?? `rating-${uid}`;
  const hintId = `${groupName}-hint`;
  const errorId = `${groupName}-error`;
  const hasHint = hint != null && hint !== false && hint !== "";
  const hasError = error != null && error !== false && error !== "";
  const describedBy =
    [hasHint ? hintId : null, hasError ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <fieldset
      role="radiogroup"
      className={cn("min-w-0", className)}
      aria-describedby={describedBy}
      aria-invalid={hasError ? true : undefined}
      aria-required={required ? true : undefined}
      disabled={disabled}
    >
      <legend className="mb-1.5 text-sm font-medium text-ink">{label}</legend>
      <div className="flex max-w-sm gap-1 sm:gap-2">
        {STEPS.map((step) => (
          <label key={step} className="min-w-0 flex-1">
            <input
              type="radio"
              name={groupName}
              value={step}
              checked={value === step}
              onChange={() => onValueChange(step)}
              className="peer sr-only"
            />
            <span
              className={cn(
                "tnum flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border border-line-strong bg-surface text-base font-medium text-ink",
                "transition-colors duration-150 hover:bg-surface-muted",
                "peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent",
                "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
                "peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
              )}
            >
              {step}
            </span>
          </label>
        ))}
      </div>
      <p
        className="mt-1 flex max-w-sm justify-between text-xs text-ink-muted"
        aria-hidden
      >
        <span>1 = low</span>
        <span>{value === null ? "Not chosen yet" : `${value} of 5`}</span>
        <span>5 = high</span>
      </p>
      {hasHint ? (
        <p id={hintId} className="mt-1 text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p
          id={errorId}
          className="mt-1 flex items-start gap-1.5 text-sm text-danger"
        >
          <AlertCircle
            aria-hidden
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={2}
          />
          <span className="min-w-0">{error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}

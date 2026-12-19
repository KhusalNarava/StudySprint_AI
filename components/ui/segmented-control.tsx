"use client";

import { LayoutGroup, motion } from "framer-motion";
import { useId, type ReactNode } from "react";
import { SPRING } from "@/components/system/motion-tokens";
import { cn } from "./cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Optional leading icon (decorative). */
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Names the group for screen readers, for example "Chart type". */
  "aria-label": string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * A small set of exclusive choices (Bars | Donut | Trend, 7D | 14D | 30D | 90D) as native radios.
 * The selected thumb slides between options (framer-motion layoutId, spring). Keyboard: Tab into
 * the group, arrow keys move the choice. States: rest, hover, selected, focus-visible, disabled.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  "aria-label": ariaLabel,
  size = "md",
  className,
}: SegmentedControlProps<T>) {
  const uid = useId();
  return (
    <LayoutGroup id={uid}>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        className={cn(
          "inline-flex max-w-full items-center gap-0.5 rounded-md border border-line bg-surface-2 p-0.5 shadow-card",
          className,
        )}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label key={option.value} className="relative min-w-0">
              {/* The thumb comes before the radio so the radio's next sibling is the visible segment
                  (peer styles and the e2e focus probe both read that sibling). */}
              {selected ? (
                <motion.span
                  aria-hidden
                  layoutId="thumb"
                  transition={SPRING}
                  className="absolute inset-0 rounded-sm border border-line-hover bg-surface-4 shadow-raised"
                />
              ) : null}
              <input
                type="radio"
                name={`segmented-${uid}`}
                value={option.value}
                checked={selected}
                onChange={() => onValueChange(option.value)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "relative flex cursor-pointer select-none items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium",
                  "transition-[transform,opacity] duration-fast ease-out active:scale-97",
                  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring",
                  "peer-disabled:cursor-not-allowed peer-disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
                  size === "sm" ? "min-h-7" : "min-h-8",
                  selected ? "text-ink" : "text-ink-subtle hover:text-ink",
                )}
              >
                {option.icon}
                {option.label}
              </span>
            </label>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

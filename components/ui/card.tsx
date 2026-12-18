import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

export interface CardProps extends ComponentPropsWithRef<"div"> {
  /** "default" sits one step above the canvas. "raised" is one more step, for a featured block. */
  tone?: "default" | "raised";
  /** Inner padding. "none" for a card that holds a full-bleed list or chart. */
  padding?: "none" | "sm" | "md";
}

const tones = {
  default: "border-line bg-surface",
  raised: "border-line-hover bg-surface-2",
} as const;

const paddings = {
  none: "",
  sm: "p-4",
  md: "p-4 sm:p-6",
} as const;

/**
 * A panel on the surface ladder: hairline border, 12 px corners, faint top edge highlight.
 * Do not nest cards; group inside a card with spacing and a border-t divider instead.
 */
export function Card({ tone = "default", padding = "md", className, ...props }: CardProps) {
  return (
    <div
      className={cn("min-w-0 rounded-lg border shadow-card", tones[tone], paddings[padding], className)}
      {...props}
    />
  );
}

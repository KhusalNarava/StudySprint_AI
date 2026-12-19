import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

export interface CardProps extends ComponentPropsWithRef<"div"> {
  /** "default" sits one step above the canvas. "raised" is one more step, for a featured block. */
  tone?: "default" | "raised";
  /** Inner padding. "none" for a card that holds a full-bleed list or chart. md = 20 px phone, 24 px wider. */
  padding?: "none" | "sm" | "md";
  /** Desktop hover: 2 px lift, accent border and cursor spotlight. Default true. */
  lift?: boolean;
  /** Render as a landmark element instead of a div. */
  as?: "div" | "section" | "article";
}

const tones = {
  default: "",
  raised: "bg-surface-2 shadow-raised",
} as const;

const paddings = {
  none: "",
  sm: "p-4",
  md: "p-card",
} as const;

/**
 * A panel: gradient fill, 1 px hairline with a brighter top edge, 14 px corners, level-1 shadow
 * (the `card-surface` utility in app/globals.css). Do not nest cards; group inside a card with
 * spacing and a border-t divider instead.
 */
export function Card({ tone = "default", padding = "md", lift = true, as: As = "div", className, ...props }: CardProps) {
  return (
    <As
      className={cn("card-surface min-w-0", !lift && "card-static", tones[tone], paddings[padding], className)}
      {...(props as ComponentPropsWithRef<"div">)}
    />
  );
}

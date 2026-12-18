import type { ComponentPropsWithRef } from "react";
import { cn } from "./cn";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "sample";

const variants: Record<BadgeVariant, string> = {
  neutral: "border-line-hover bg-surface-3 text-ink-muted",
  accent: "border-transparent bg-accent-soft text-accent-soft-ink",
  success: "border-transparent bg-success-soft text-success",
  warning: "border-transparent bg-warning-soft text-warning",
  danger: "border-transparent bg-danger-soft text-danger",
  info: "border-transparent bg-info-soft text-info",
  // Dashed outline so sample records read differently from real ones even without colour.
  sample: "border-dashed border-line-strong bg-transparent text-ink-muted",
};

export interface BadgeProps extends ComponentPropsWithRef<"span"> {
  variant?: BadgeVariant;
}

/** Small status label. Always carries text; never rely on its colour alone. */
export function Badge({
  variant = "neutral",
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "tnum inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-px text-xs font-medium [&_svg]:shrink-0",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

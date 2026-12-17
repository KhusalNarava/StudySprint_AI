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
  neutral: "border-line bg-surface-muted text-ink-muted",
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
        "inline-flex max-w-full items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-medium",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

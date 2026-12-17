import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent font-medium " +
  "transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary:
    "border-line-strong bg-surface text-ink hover:bg-surface-muted",
  ghost: "text-ink hover:bg-surface-muted",
  danger: "bg-danger-solid text-on-danger hover:opacity-90",
};

// md and lg are always at least 44px. sm is 36px for a mouse and 44px on touch screens.
const sizes: Record<ButtonSize, string> = {
  sm: "min-h-9 min-w-9 px-3 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  md: "min-h-11 min-w-11 px-4 text-sm",
  lg: "min-h-12 min-w-12 px-5 text-base",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}

export interface IconButtonProps
  extends Omit<ComponentPropsWithRef<"button">, "aria-label" | "children"> {
  /** Required. Names the action for screen readers and shows as a tooltip. */
  "aria-label": string;
  /** A decorative icon element, for example <X aria-hidden />. */
  icon: ReactNode;
  variant?: Exclude<ButtonVariant, "primary">;
  size?: ButtonSize;
}

/** Square icon-only button. The aria-label is required by the type. */
export function IconButton({
  icon,
  variant = "ghost",
  size = "md",
  type = "button",
  className,
  title,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      title={title ?? props["aria-label"]}
      className={buttonClasses(variant, size, cn("px-0", className))}
      {...props}
    >
      {icon}
    </button>
  );
}

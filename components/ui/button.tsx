import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "relative inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-md border font-semibold " +
  "transition-[transform,opacity] duration-fast ease-out " +
  "active:scale-97 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:shrink-0";

// Five states each: rest, hover, pressed (.97 scale + darker fill), focus-visible (global ring), disabled (50%).
const variants: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-accent-solid text-on-accent shadow-card hover:bg-accent-solid-hover active:bg-accent-solid-pressed",
  secondary:
    "border-line-hover bg-surface-2 text-ink shadow-card hover:border-line-strong hover:bg-surface-3 active:bg-surface-4",
  ghost:
    "border-transparent text-ink-muted hover:bg-surface-3 hover:text-ink active:bg-surface-4",
  danger:
    "border-transparent bg-danger-solid text-on-danger shadow-card hover:opacity-90 active:opacity-100",
};

// A mouse gets compact controls (32 / 36 / 44 px). Touch screens (pointer: coarse) always get 44 px or more.
const sizes: Record<ButtonSize, string> = {
  sm: "min-h-8 min-w-8 px-2.5 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  md: "min-h-9 min-w-9 px-3.5 text-sm pointer-coarse:min-h-11 pointer-coarse:min-w-11",
  lg: "min-h-11 min-w-11 px-5 text-base",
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

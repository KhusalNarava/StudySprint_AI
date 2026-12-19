"use client";

import { motion } from "framer-motion";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { DURATION_BASE, EASE_OUT } from "@/components/system/motion-tokens";
import { cn } from "./cn";

export interface CheckboxProps extends Omit<ComponentPropsWithRef<"input">, "type" | "children"> {
  /** Visible label. The whole row is the click target (44 px tall on touch). */
  label: ReactNode;
  checked: boolean;
}

/**
 * Native checkbox with a drawn tick. States: rest, hover, checked (tick draws in), focus-visible
 * (ring on the box), disabled (50%).
 */
export function Checkbox({ label, checked, className, disabled, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "inline-flex min-h-9 cursor-pointer select-none items-center gap-2.5 text-sm text-ink pointer-coarse:min-h-11",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <input type="checkbox" checked={checked} disabled={disabled} className="peer sr-only" {...props} />
      <span
        aria-hidden
        className={cn(
          "inline-flex size-4.5 shrink-0 items-center justify-center rounded-xs border transition-transform duration-fast ease-out active:scale-90",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring",
          checked
            ? "border-accent-solid bg-accent-solid text-on-accent"
            : "border-line-strong bg-surface-2 hover:border-ink-subtle",
        )}
      >
        <svg viewBox="0 0 16 16" fill="none" className="size-3.5">
          <motion.path
            d="M3.5 8.5l3 3 6-7"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={{ duration: DURATION_BASE, ease: EASE_OUT }}
          />
        </svg>
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  );
}

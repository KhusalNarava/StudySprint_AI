"use client";

import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { ICON_STROKE } from "./icons";

export interface InfoPopoverProps {
  /** What the panel explains, for the button's name: "How weekly progress is calculated". */
  label: string;
  /** The how-it-is-calculated text. Short: two or three sentences. */
  children: ReactNode;
  /** Which edge the panel lines up with. Default "end" (right edge). */
  align?: "start" | "end";
  className?: string;
}

/**
 * The small "?" button beside a section title. It opens a short note on how the numbers are made.
 * A disclosure, not a dialog: Tab order stays in the page, Escape or a click outside closes it and
 * focus goes back to the button. Replaces the "How this works" accordions.
 */
export function InfoPopover({ label, children, align = "end", className }: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <span ref={rootRef} className={cn("relative inline-flex", className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-full text-ink-subtle pointer-coarse:size-11",
          "transition-[transform,opacity] duration-fast ease-out hover:text-ink active:scale-97",
          open && "text-accent",
        )}
      >
        <HelpCircle aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
      </button>
      {open ? (
        <span
          id={panelId}
          role="note"
          className={cn(
            "absolute top-full z-(--z-popover) mt-1 w-72 max-w-[calc(100vw-2rem)] animate-scale-in rounded-lg border border-line-hover bg-surface-overlay p-3 text-left text-sm font-normal text-ink-muted shadow-overlay",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {children}
        </span>
      ) : null}
    </span>
  );
}

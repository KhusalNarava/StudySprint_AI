"use client";

import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { FloatingPanel } from "./floating";
import { ICON_STROKE } from "./icons";

export interface InfoPopoverProps {
  /** What the panel explains, for the button's name: "How weekly progress is calculated". */
  label: string;
  /** The how-it-is-calculated text. Short: two or three sentences. */
  children: ReactNode;
  /** Which edge the panel lines up with. Default "start": the "?" sits after a left-side title, so the panel grows right, over its own card, never over the sidebar. */
  align?: "start" | "end";
  className?: string;
}

/**
 * The small "?" button beside a section title. It opens a short note on how the numbers are made.
 * A disclosure, not a dialog: Tab order stays in the page, Escape or a click outside closes it and
 * focus goes back to the button. Replaces the "How this works" accordions.
 */
export function InfoPopover({ label, children, align = "start", className }: InfoPopoverProps) {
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
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !document.getElementById(panelId)?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, panelId]);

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
        // Portalled and fixed, then clamped inside the viewport: an absolute panel inside the card grew
        // past the card edge over the sidebar, and the card's stacking context let neighbours paint over it.
        <FloatingPanel
          anchorRef={buttonRef}
          align={align}
          id={panelId}
          role="note"
          className="z-(--z-popover) block w-72 max-w-[calc(100vw-1rem)] animate-fade-in rounded-lg border border-line-hover bg-surface-overlay p-3 text-left text-sm font-normal text-ink-muted shadow-overlay"
        >
          {children}
        </FloatingPanel>
      ) : null}
    </span>
  );
}

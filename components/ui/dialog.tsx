"use client";

import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ComponentProps, type ReactNode } from "react";
import { IconButton } from "./button";
import { cn } from "./cn";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Required. Screen readers read it after the title. */
  description: ReactNode;
  /** Buttons row, shown under the content. */
  footer?: ReactNode;
  /** Show the close (X) button. Default true. */
  showClose?: boolean;
  /** Pass through to Radix to choose the first focused control. */
  onOpenAutoFocus?: ComponentProps<typeof RadixDialog.Content>["onOpenAutoFocus"];
  /** "alertdialog" for a question that must be answered before going on (confirmations). Default "dialog". */
  role?: "dialog" | "alertdialog";
  className?: string;
  children?: ReactNode;
}

/**
 * Modal dialog. Focus is trapped inside and returns to the opener on close.
 * It never exceeds the viewport: the body scrolls on small screens.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  showClose = true,
  onOpenAutoFocus,
  role = "dialog",
  className,
  children,
}: DialogProps) {
  // Radix only restores focus to a <Trigger>. These dialogs open from state, so remember
  // the control that had focus when the dialog opened and give focus back to it on close.
  const openerRef = useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-(--z-overlay) bg-overlay data-[state=open]:animate-fade-in" />
        <RadixDialog.Content
          role={role}
          onOpenAutoFocus={(event) => {
            openerRef.current =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            onOpenAutoFocus?.(event);
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const opener = openerRef.current;
            if (opener?.isConnected) opener.focus();
            // The opener can be gone (for example a table row that was redrawn). Focus must not fall to the page body.
            else if (!document.activeElement || document.activeElement === document.body) {
              document.querySelector<HTMLElement>("main")?.focus();
            }
            openerRef.current = null;
          }}
          className={cn(
            "fixed left-1/2 top-1/2 z-(--z-overlay) flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col",
            "overflow-hidden rounded-xl border border-line-hover bg-surface-overlay text-ink shadow-overlay",
            // Enter only. An exit animation would keep the closing dialog (and its focus trap) alive for a moment.
            // It moves but never scales, so control sizes measure true from the first frame.
            "data-[state=open]:animate-dialog-in",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3 px-6 pb-2 pt-6">
            <div className="min-w-0">
              <RadixDialog.Title className="text-lg font-semibold text-ink">
                {title}
              </RadixDialog.Title>
              <RadixDialog.Description className="mt-1 text-sm text-ink-subtle">
                {description}
              </RadixDialog.Description>
            </div>
            {showClose ? (
              <RadixDialog.Close asChild>
                <IconButton
                  aria-label="Close"
                  icon={<X aria-hidden className="size-4" />}
                  size="sm"
                  className="-mr-2 -mt-1.5"
                />
              </RadixDialog.Close>
            ) : null}
          </div>
          {children ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              {children}
            </div>
          ) : null}
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
              {footer}
            </div>
          ) : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

"use client";

import { useRef, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** State exactly what will happen, for example "This deletes all 42 study entries from this browser. This cannot be undone." */
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Runs when the student confirms. The dialog closes right after. */
  onConfirm: () => void;
  /** Use the danger style for deletes. Default true. */
  destructive?: boolean;
}

/**
 * Asks before an action that cannot be undone. Focus starts on Cancel, so Enter
 * never confirms by accident. Escape and Cancel both leave everything unchanged.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  destructive = true,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      showClose={false}
      role="alertdialog"
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        cancelRef.current?.focus();
      }}
      footer={
        <>
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}

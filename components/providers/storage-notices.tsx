"use client";

import { AlertTriangle, Info, X } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

interface NoticeProps {
  tone: "info" | "warning";
  dismissLabel: string;
  onDismiss: () => void;
  children: ReactNode;
}

function Notice({ tone, dismissLabel, onDismiss, children }: NoticeProps) {
  const Icon = tone === "warning" ? AlertTriangle : Info;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 border-b border-line px-4 py-2 text-sm text-ink lg:px-6",
        tone === "warning" ? "bg-warning-soft" : "bg-info-soft",
      )}
    >
      <Icon
        aria-hidden
        className={cn("mt-2.5 size-4 shrink-0", tone === "warning" ? "text-warning" : "text-info")}
      />
      <p className="min-w-0 flex-1 py-2 wrap-anywhere">{children}</p>
      <IconButton
        aria-label={dismissLabel}
        icon={<X aria-hidden className="size-4" />}
        size="md"
        onClick={onDismiss}
      />
    </div>
  );
}

export interface StorageNoticesProps {
  /** Shown once when saved data could not be read or saving is turned off. */
  loadNotice: string | null;
  onDismissLoadNotice: () => void;
  /** Shown while saving fails. */
  saveWarning: string | null;
  onDismissSaveWarning: () => void;
}

/** Calm, non-blocking messages about saved data. They sit above the app and never cover it. */
export function StorageNotices({
  loadNotice,
  onDismissLoadNotice,
  saveWarning,
  onDismissSaveWarning,
}: StorageNoticesProps) {
  if (!loadNotice && !saveWarning) return null;
  return (
    <div>
      {loadNotice ? (
        <Notice tone="info" dismissLabel="Dismiss saved-data notice" onDismiss={onDismissLoadNotice}>
          {loadNotice}
        </Notice>
      ) : null}
      {saveWarning ? (
        <Notice tone="warning" dismissLabel="Dismiss save warning" onDismiss={onDismissSaveWarning}>
          {saveWarning}
        </Notice>
      ) : null}
    </div>
  );
}

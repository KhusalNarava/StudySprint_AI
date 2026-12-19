import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ICON_STROKE } from "@/components/system/icons";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: ReactNode;
  /** Say what belongs here and what the student can do next. */
  description: ReactNode;
  /** Optional next-step control. Nothing is rendered when it is missing. */
  action?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  headingLevel = 2,
  className,
}: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  // One empty state everywhere: an accent-tinted icon tile, a title that names what is missing,
  // one sentence on what belongs here, and at most one next step. No box of its own (it usually sits
  // in a card, and cards never nest); a soft top light gives it depth.
  return (
    <div
      className={cn(
        "top-light flex animate-rise-in flex-col items-start gap-3 rounded-lg px-5 py-10 sm:items-center sm:text-center",
        className,
      )}
    >
      {Icon ? (
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent shadow-card">
          <Icon aria-hidden className="size-5" strokeWidth={ICON_STROKE} />
        </span>
      ) : null}
      <Heading className="text-lg font-semibold text-ink">
        {title}
      </Heading>
      <p className="max-w-prose text-sm text-ink-subtle">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

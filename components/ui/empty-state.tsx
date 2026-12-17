import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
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
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong px-5 py-8 sm:items-center sm:text-center",
        className,
      )}
    >
      {Icon ? (
        <Icon aria-hidden className="size-8 text-ink-subtle" strokeWidth={1.5} />
      ) : null}
      <Heading className="font-serif text-lg font-semibold text-ink">
        {title}
      </Heading>
      <p className="max-w-prose text-sm text-ink-muted">{description}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

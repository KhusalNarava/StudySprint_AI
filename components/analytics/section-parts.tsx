import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export interface SectionHeaderProps {
  /** Id for the h2, so the section can name itself with aria-labelledby. */
  headingId: string;
  title: string;
  /** One short line under the title. Long explanations go in <HowItWorks>. */
  summary?: ReactNode;
  /** Usually a <HowItWorks>. */
  children?: ReactNode;
}

/** Title, one quiet line, then an optional disclosure. Every analytics section opens like this. */
export function SectionHeader({ headingId, title, summary, children }: SectionHeaderProps) {
  return (
    <header className="flex min-w-0 flex-col gap-1">
      <h2 id={headingId} className="text-lg font-semibold text-ink">
        {title}
      </h2>
      {summary ? <p className="max-w-prose text-sm text-ink-subtle">{summary}</p> : null}
      {children}
    </header>
  );
}

export interface SectionEmptyProps {
  icon: LucideIcon;
  children: ReactNode;
  /** Optional title line above the text. */
  title?: ReactNode;
}

/** The quiet, dashed note a section shows when it has nothing to draw yet. */
export function SectionEmpty({ icon: Icon, title, children }: SectionEmptyProps) {
  return (
    <div className="flex animate-fade-in items-start gap-3 rounded-lg border border-dashed border-line-hover px-4 py-5 sm:px-5">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-line-hover bg-surface-2 text-ink-subtle shadow-card">
        <Icon aria-hidden className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 max-w-prose text-sm text-ink-subtle">
        {title ? <p className="font-semibold text-ink">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

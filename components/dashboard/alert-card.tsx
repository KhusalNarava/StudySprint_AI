import { Children, useId, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Local to the workspace: a calm alert card on the surface ladder. The tone shows as a small
 * status dot and a text label, never as a coloured box. (components/ui/alert-card.tsx keeps the
 * tinted style for other screens.)
 */
export type AlertTone = "info" | "success" | "warning";

const tones = {
  info: { label: "Information", dot: "bg-info", text: "text-info" },
  success: { label: "Good news", dot: "bg-success", text: "text-success" },
  warning: { label: "Heads up", dot: "bg-warning", text: "text-warning" },
} as const;

export function WorkspaceAlertCard({
  tone,
  title,
  children,
  actions,
}: {
  tone: AlertTone;
  title: ReactNode;
  /** The reason, in direct language, built from stored data. */
  children: ReactNode;
  /** Real, working controls only. Nothing is drawn for an empty slot. */
  actions?: ReactNode;
}) {
  const titleId = useId();
  const { label, dot, text } = tones[tone];
  const hasActions = Children.toArray(actions).length > 0;

  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 animate-rise-in rounded-lg border border-line-hover bg-surface-2 p-4 shadow-raised"
    >
      <p aria-hidden className={cn("flex items-center gap-2 text-xs font-medium", text)}>
        <span className={cn("size-1.5 rounded-full", dot)} />
        {label}
      </p>
      <h3 id={titleId} className="mt-2 text-base font-semibold text-ink">
        <span className="sr-only">{label}: </span>
        {title}
      </h3>
      <div className="mt-1 text-sm text-ink-muted">{children}</div>
      {hasActions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
    </section>
  );
}

/**
 * The quieter version for every alert after the first: one compact row, still with the tone dot
 * and the text label. It wraps on a narrow screen instead of cutting the reason off. It has no
 * button; the page already has one "Log a session".
 */
export function WorkspaceAlertRow({
  tone,
  title,
  children,
}: {
  tone: AlertTone;
  title: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const { label, dot, text } = tones[tone];

  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 px-4 py-2.5 transition-colors duration-fast ease-out hover:bg-surface-2"
    >
      <p aria-hidden className={cn("flex shrink-0 items-center gap-1.5 text-xs font-medium", text)}>
        <span className={cn("size-1.5 rounded-full", dot)} />
        {label}
      </p>
      <h3 id={titleId} className="text-sm font-medium text-ink">
        <span className="sr-only">{label}: </span>
        {title}
      </h3>
      <p className="min-w-0 text-sm text-ink-subtle">{children}</p>
    </section>
  );
}
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import { Children, useId, type ReactNode } from "react";
import { ICON_STROKE } from "@/components/system/icons";
import { cn } from "./cn";

export type AlertTone = "info" | "success" | "warning" | "danger";

const tones = {
  info: {
    icon: Info,
    label: "Information",
    box: "border-transparent bg-info-soft",
    text: "text-info",
  },
  success: {
    icon: CheckCircle2,
    label: "Good news",
    box: "border-transparent bg-success-soft",
    text: "text-success",
  },
  warning: {
    icon: AlertTriangle,
    label: "Heads up",
    box: "border-transparent bg-warning-soft",
    text: "text-warning",
  },
  danger: {
    icon: OctagonAlert,
    label: "Needs attention",
    box: "border-transparent bg-danger-soft",
    text: "text-danger",
  },
} as const;

export interface AlertCardProps {
  tone?: AlertTone;
  title: ReactNode;
  /** The reason, in direct language, built from stored data. */
  children: ReactNode;
  /**
   * Action slot. Pass real, working controls only. When it is missing or empty nothing
   * is rendered for it, so there are never dead or disabled placeholder buttons.
   */
  actions?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

export function AlertCard({
  tone = "info",
  title,
  children,
  actions,
  headingLevel = 3,
  className,
}: AlertCardProps) {
  const titleId = useId();
  const Heading = `h${headingLevel}` as const;
  const { icon: Icon, label, box, text } = tones[tone];
  const hasActions = Children.toArray(actions).length > 0;

  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex min-w-0 animate-rise-in gap-3 rounded-lg border p-4 shadow-card", box, className)}
    >
      <Icon aria-hidden strokeWidth={ICON_STROKE} className={cn("mt-0.5 size-4.5 shrink-0", text)} />
      <div className="min-w-0 flex-1">
        <Heading id={titleId} className="text-sm font-semibold text-ink">
          <span className="sr-only">{label}: </span>
          {title}
        </Heading>
        <div className="mt-1 text-sm text-ink-muted">{children}</div>
        {hasActions ? (
          <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
        ) : null}
      </div>
    </section>
  );
}

import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * A titled panel of the workspace on the surface ladder. The heading names the region for
 * screen readers. The title is a quiet label; the value inside the panel carries the weight.
 */
export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  tone = "default",
  children,
  className,
}: {
  title: ReactNode;
  /** One line under the title, for example the time window the numbers cover. */
  description?: ReactNode;
  /** Small decorative icon before the title. */
  icon?: LucideIcon;
  /** A control on the right of the title row. */
  action?: ReactNode;
  /** "raised" sits one step above the default panel, for the featured block. */
  tone?: "default" | "raised";
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "min-w-0 rounded-lg border p-4 shadow-card sm:p-5",
        tone === "raised" ? "border-line-hover bg-surface-2" : "border-line bg-surface",
        className,
      )}
    >
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id={headingId} className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink-muted">
          {Icon ? <Icon aria-hidden className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} /> : null}
          <span className="min-w-0">{title}</span>
        </h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? <p className="mt-0.5 text-xs text-ink-subtle">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

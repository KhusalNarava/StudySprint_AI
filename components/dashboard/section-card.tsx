import { useId, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/** A titled block of the workspace. The heading names the region for screen readers. */
export function SectionCard({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  /** One line under the title, for example the time window the numbers cover. */
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn("min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5", className)}
    >
      <h2 id={headingId} className="font-serif text-lg font-semibold text-ink">
        {title}
      </h2>
      {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

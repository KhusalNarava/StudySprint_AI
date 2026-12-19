import type { ReactNode, Ref } from "react";
import { cn } from "@/components/ui/cn";

export interface PageHeaderProps {
  /** The page heading (h1). */
  title: ReactNode;
  /** One line: what this page is for, for example "What should I do today?". */
  purpose?: ReactNode;
  /** The ONE primary action of the page. Secondary actions belong in the page, not here. */
  action?: ReactNode;
  /** The shell moves focus to the heading after a navigation. */
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}

/** Same header on every page: title, one-line purpose, primary action on the right. */
export function PageHeader({ title, purpose, action, headingRef, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-10", className)}>
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-ink">
          {title}
        </h1>
        {purpose ? <p className="mt-1 text-base text-ink-subtle">{purpose}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

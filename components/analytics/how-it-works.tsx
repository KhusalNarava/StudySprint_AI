import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/**
 * A small disclosure for the long explanation under a heading, so the picture comes first.
 * The words stay in the page (a closed <details> keeps its content in the DOM) and a keyboard
 * or screen reader user opens it like any other disclosure.
 */
export function HowItWorks({ children }: { children: ReactNode }) {
  return (
    <details className="group min-w-0">
      <summary className="-ml-1.5 inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md px-1.5 text-xs font-medium text-ink-subtle transition-colors duration-fast ease-out hover:bg-surface-3 hover:text-ink pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 transition-transform duration-fast ease-out group-open:rotate-90" />
        How this works
      </summary>
      <div className="mt-2 flex max-w-prose flex-col gap-2 border-l border-line pl-4 text-sm text-ink-muted">
        {children}
      </div>
    </details>
  );
}

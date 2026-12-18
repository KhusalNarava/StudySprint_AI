"use client";

import { RotateCcw } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { SubjectFreshness } from "@/lib/analytics";
import { formatDisplayDate } from "@/lib/date";
import { plural } from "./format";

export interface FreshnessSectionProps {
  /** Lowest freshness first, as the library returns it. */
  freshness: readonly SubjectFreshness[];
  /** Opens the entry form with this subject already filled in. */
  onRevise: (subject: string) => void;
}

/** Estimated revision freshness per subject, with a Revise action. Always labelled an estimate. */
export function FreshnessSection({ freshness, onRevise }: FreshnessSectionProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h2 id={headingId} className="font-serif text-xl font-semibold text-ink">
          Revision freshness
        </h2>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          An estimate from how long ago you last studied a subject and the confidence you gave it then. A lower value
          suggests it may be time to revise. It is not a measured memory score. This list uses all of your history, not
          only the window above.
        </p>
      </div>

      {freshness.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-muted">
          Freshness appears once you have logged a study session.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {freshness.map((item) => (
            <li
              key={item.subjectKey}
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:gap-6"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold text-ink">{item.subject}</p>
                <ProgressBar
                  className="mt-2"
                  value={item.freshness}
                  max={100}
                  label={
                    <>
                      Estimated revision freshness
                      <VisuallyHidden>{`, ${item.subject}`}</VisuallyHidden>
                    </>
                  }
                  valueText={`${item.freshness} out of 100 (estimate)`}
                />
                <p className="mt-2 text-sm text-ink-muted">
                  Last studied {formatDisplayDate(item.lastStudiedDate)} ({plural(item.daysSince, "day")} ago). Latest
                  confidence used: {item.latestEffectiveConfidence} of 5.
                </p>
              </div>
              <Button
                variant="secondary"
                aria-label={`Revise ${item.subject}`}
                onClick={() => onRevise(item.subject)}
                className="self-start sm:self-center"
              >
                <RotateCcw aria-hidden className="size-4" />
                Revise
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

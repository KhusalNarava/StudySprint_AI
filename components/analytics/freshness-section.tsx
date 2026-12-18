"use client";

import { Hourglass, RotateCcw } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { SubjectFreshness } from "@/lib/analytics";
import { formatDisplayDate } from "@/lib/date";
import { plural } from "./format";
import { HowItWorks } from "./how-it-works";
import { SectionEmpty, SectionHeader } from "./section-parts";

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
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <SectionHeader headingId={headingId} title="Revision freshness" summary="Estimates only, lowest first.">
        <HowItWorks>
          <p>
            An estimate from how long ago you last studied a subject and the confidence you gave it then. A lower value
            suggests it may be time to revise. It is not a measured memory score. This list uses all of your history, not
            only the window above.
          </p>
        </HowItWorks>
      </SectionHeader>

      {freshness.length === 0 ? (
        <SectionEmpty icon={Hourglass}>
          <p>Freshness appears once you have logged a study session.</p>
        </SectionEmpty>
      ) : (
        <Card padding="none">
          <ul className="flex flex-col divide-y divide-line">
            {freshness.map((item) => (
              <li
                key={item.subjectKey}
                className="flex min-w-0 flex-col gap-3 p-4 transition-colors duration-fast ease-out hover:bg-surface-2 sm:flex-row sm:items-center sm:gap-6 sm:px-6"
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
                  <p className="mt-2 text-xs text-ink-subtle">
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
        </Card>
      )}
    </section>
  );
}

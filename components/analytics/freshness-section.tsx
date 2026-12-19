"use client";

import { Hourglass, RotateCcw } from "lucide-react";
import { GrowBar } from "@/components/system/motion";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { SubjectFreshness } from "@/lib/analytics";
import { formatDisplayDate } from "@/lib/date";
import { subjectColorVar, type SubjectColorMap } from "@/lib/subject-color";
import { plural } from "./format";

export interface FreshnessSectionProps {
  /** Lowest freshness first, as the library returns it. */
  freshness: readonly SubjectFreshness[];
  /** Opens the entry form with this subject already filled in. */
  onRevise: (subject: string) => void;
  /** Colours for the subjects on screen (see subjectColorMap). */
  colors?: SubjectColorMap;
}

/** Estimated revision freshness per subject, with a Revise action. Always labelled an estimate. */
export function FreshnessSection({ freshness, onRevise, colors }: FreshnessSectionProps) {
  const least = freshness[0];
  return (
    <SectionCard
      title="Revision freshness"
      headline={
        least
          ? `Estimate only: ${least.subject} looks the least fresh, so it may be time to revise it.`
          : "Estimates only, lowest first."
      }
      infoLabel="How revision freshness is estimated"
      info={
        <>
          An estimate from how long ago you last studied a subject and the confidence you gave it then. A lower value
          suggests it may be time to revise. It is not a measured memory score. This list uses all of your history, not
          only the window above.
        </>
      }
      lift={false}
      className="h-full"
    >
      {freshness.length === 0 ? (
        <EmptyState
          icon={Hourglass}
          headingLevel={3}
          title="No freshness yet"
          description="Freshness appears once you have logged a study session."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {freshness.map((item, index) => (
            <li
              key={item.subjectKey}
              className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-2 break-words font-semibold text-ink">
                    <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: subjectColorVar(item.subject, colors) }} />
                    {item.subject}
                  </p>
                  <p className="tnum shrink-0 text-sm text-ink-muted">{item.freshness} of 100</p>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Estimated revision freshness, ${item.subject}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.freshness}
                  aria-valuetext={`${item.freshness} out of 100 (estimate)`}
                  className="mt-2"
                >
                  <GrowBar value={item.freshness / 100} tone="subject" color={subjectColorVar(item.subject, colors)} index={index} />
                </div>
                <p className="mt-2 text-xs text-ink-subtle">
                  Last studied {formatDisplayDate(item.lastStudiedDate)} ({plural(item.daysSince, "day")} ago). Latest
                  confidence used: {item.latestEffectiveConfidence} of 5.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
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
    </SectionCard>
  );
}

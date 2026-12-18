import { Clock, TrendingDown } from "lucide-react";
import { minutesToHoursLabel } from "@/lib/schemas";
import { type WeakestSubject } from "@/lib/selectors";
import { formatAverage } from "@/lib/analytics";
import { SectionCard } from "./section-card";

/** Said once at the top of the workspace. The cards below do not repeat it. */
export const WINDOW_NOTE = "The numbers below cover the last 7 days: today and the 6 days before.";

/** Total study time in the rolling 7-day window. */
export function LastSevenDaysCard({ minutes }: { minutes: number }) {
  return (
    <SectionCard title="Last 7 days" icon={Clock}>
      <p className="tnum text-3xl font-semibold text-ink">{minutesToHoursLabel(minutes)}</p>
      <p className="mt-1 text-sm text-ink-subtle">
        {minutes === 0 ? "Nothing logged in this period yet." : "Studied in total."}
      </p>
    </SectionCard>
  );
}

/** The subject with the lowest average confidence in the window, or an honest "not enough data". */
export function WeakestSubjectCard({ weakest }: { weakest: WeakestSubject | null }) {
  return (
    <SectionCard title="Weakest subject" icon={TrendingDown}>
      {weakest ? (
        <>
          <p className="break-words text-xl font-semibold text-ink">{weakest.subject}</p>
          <dl className="tnum mt-2 flex flex-col gap-0.5 text-sm text-ink-subtle">
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Average confidence:</dt>
              <dd className="font-medium text-ink-muted">{formatAverage(weakest.averageConfidence)} out of 5</dd>
            </div>
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Lowest single rating:</dt>
              <dd className="font-medium text-ink-muted">{weakest.lowestRating} out of 5</dd>
            </div>
          </dl>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-ink">Not enough data yet</p>
          <p className="mt-1 text-sm text-ink-subtle">
            Log a session with a confidence rating in the last 7 days to see which subject needs the most attention.
          </p>
        </>
      )}
    </SectionCard>
  );
}

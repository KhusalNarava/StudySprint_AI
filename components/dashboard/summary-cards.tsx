import { minutesToHoursLabel } from "@/lib/schemas";
import { type WeakestSubject } from "@/lib/selectors";
import { formatAverage } from "@/lib/analytics";
import { SectionCard } from "./section-card";

/** Said once at the top of the workspace. The cards below do not repeat it. */
export const WINDOW_NOTE = "The numbers below cover the last 7 days: today and the 6 days before.";

/** Total study time in the rolling 7-day window. */
export function LastSevenDaysCard({ minutes }: { minutes: number }) {
  return (
    <SectionCard title="Last 7 days">
      <p className="tnum font-serif text-3xl font-semibold text-ink">{minutesToHoursLabel(minutes)}</p>
      <p className="mt-0.5 text-sm text-ink-muted">
        {minutes === 0 ? "Nothing logged in this period yet." : "Studied in total."}
      </p>
    </SectionCard>
  );
}

/** The subject with the lowest average confidence in the window, or an honest "not enough data". */
export function WeakestSubjectCard({ weakest }: { weakest: WeakestSubject | null }) {
  return (
    <SectionCard title="Weakest subject">
      {weakest ? (
        <>
          <p className="break-words font-serif text-xl font-semibold text-ink">{weakest.subject}</p>
          <dl className="tnum mt-1 flex flex-col gap-0.5 text-sm text-ink-muted">
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Average confidence:</dt>
              <dd className="font-medium text-ink">{formatAverage(weakest.averageConfidence)} out of 5</dd>
            </div>
            <div className="flex flex-wrap gap-x-1.5">
              <dt>Lowest single rating:</dt>
              <dd className="font-medium text-ink">{weakest.lowestRating} out of 5</dd>
            </div>
          </dl>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-ink">Not enough data yet</p>
          <p className="mt-0.5 text-sm text-ink-muted">
            Log a session with a confidence rating in the last 7 days to see which subject needs the most attention.
          </p>
        </>
      )}
    </SectionCard>
  );
}

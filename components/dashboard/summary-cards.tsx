"use client";

import { motion } from "framer-motion";
import { CountUp } from "@/components/system/motion";
import { DURATION_SLOW, EASE_OUT, STAGGER } from "@/components/system/motion-tokens";
import { SectionCard } from "@/components/system/section-card";
import { formatAverage } from "@/lib/analytics";
import { sparklinePoints, type DailyPoint } from "@/lib/chart-data";
import { minutesToHoursLabel } from "@/lib/schemas";
import { type WeakestSubject } from "@/lib/selectors";

/** Said once, in the "?" popover of the Last 7 days card. */
export const WINDOW_NOTE = "The numbers cover the last 7 days: today and the 6 days before.";

const BAR_BOX = 100;

/** Seven small bars, one per day, oldest first. Decorative: the chart's hidden table carries the numbers. */
function MiniBars({ days }: { days: readonly DailyPoint[] }) {
  const { max } = sparklinePoints(
    days.map((day) => day.minutes),
    BAR_BOX,
    BAR_BOX,
  );
  return (
    <ul aria-hidden className="flex h-10 items-end gap-1.5">
      {days.map((day, index) => {
        const share = max > 0 ? day.minutes / max : 0;
        return (
          <li
            key={day.date}
            title={`${day.label}: ${minutesToHoursLabel(day.minutes)}`}
            className="flex h-full flex-1 items-end"
          >
            <motion.span
              className="block w-full origin-bottom rounded-sm bg-accent-solid"
              style={{ height: `${Math.max(share * 100, day.minutes > 0 ? 8 : 4)}%`, opacity: day.minutes > 0 ? 1 : 0.25 }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: DURATION_SLOW, ease: EASE_OUT, delay: index * STAGGER }}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Total study time in the rolling 7-day window, with one mini bar per day. */
export function LastSevenDaysCard({ minutes, days }: { minutes: number; days: readonly DailyPoint[] }) {
  return (
    <SectionCard
      title="Last 7 days"
      headline={minutes === 0 ? "Nothing logged in this period yet." : "Studied in total."}
      info={WINDOW_NOTE}
      infoLabel="How the last 7 days are counted"
    >
      <p className="tnum text-2xl font-semibold text-ink">
        <CountUp value={minutes} format={minutesToHoursLabel} />
      </p>
      <div className="mt-3">
        <MiniBars days={days} />
      </div>
    </SectionCard>
  );
}

const WEAKEST_INFO =
  "The subject with the lowest average confidence among the sessions of the last 7 days. If two subjects tie, the one you studied less comes first.";

/** The subject with the lowest average confidence in the window, or an honest "not enough data". */
export function WeakestSubjectCard({ weakest }: { weakest: WeakestSubject | null }) {
  return (
    <SectionCard title="Weakest subject" info={WEAKEST_INFO} infoLabel="How the weakest subject is chosen">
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

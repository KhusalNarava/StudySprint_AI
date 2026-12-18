import { ChevronRight } from "lucide-react";
import type { CSSProperties } from "react";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { SubjectMinutes } from "@/lib/selectors";

// Five series colours that stay apart for colour-blind readers. They cycle; the name and the
// value on every row and the table below carry the same facts, so colour is never the only cue.
const BAR_COLORS = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5"] as const;

// Smallest bar that is still visible, as a share of the track.
const MIN_BAR_PERCENT = 2;

/**
 * Study time per subject for the last 7 days: one row per subject with its name, a bar and the
 * time, drawn from plain elements so it follows the tokens and the reduced-motion rule. The same
 * numbers are in a table for screen readers and anyone who prefers text.
 */
export function SubjectTimeChart({ rows }: { rows: readonly SubjectMinutes[] }) {
  const max = Math.max(1, ...rows.map((row) => row.minutes));

  return (
    <div>
      <div
        role="img"
        aria-label="Bar chart of study time per subject over the last 7 days. The same numbers are in the table below."
      >
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => {
            const percent = Math.max(MIN_BAR_PERCENT, Math.round((row.minutes / max) * 100));
            const time = minutesToHoursLabel(row.minutes);
            return (
              <li
                key={row.subjectKey}
                title={`${row.subject}: ${time}`}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5"
              >
                <span className="min-w-0 truncate text-sm text-ink">{row.subject}</span>
                <span className="tnum text-sm font-medium text-ink-muted">{time}</span>
                <span className="col-span-2 h-2 overflow-hidden rounded-full bg-surface-3">
                  <span
                    className={`block h-full min-w-1 origin-left animate-grow-x rounded-full ${BAR_COLORS[index % BAR_COLORS.length]}`}
                    // Each bar starts a little after the one above it: a third of the fast duration per row.
                    style={{ width: `${percent}%`, animationDelay: "calc(var(--row) * var(--duration-fast) / 3)", "--row": index } as CSSProperties}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <details className="group mt-4 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm font-medium text-accent hover:text-ink [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden
            className="size-4 transition-transform duration-fast ease-out group-open:rotate-90"
          />
          View the same data as a table
        </summary>
        <table className="mt-1 w-full border-collapse text-left">
          <caption className="sr-only">Study time per subject, last 7 days</caption>
          <thead>
            <tr className="border-b border-line text-ink-subtle">
              <th scope="col" className="py-1.5 pr-3 text-xs font-medium">
                Subject
              </th>
              <th scope="col" className="py-1.5 text-right text-xs font-medium">
                Time studied
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.subjectKey} className="border-b border-line last:border-b-0">
                <th scope="row" className="min-w-0 break-words py-2 pr-3 font-normal text-ink">
                  {row.subject}
                </th>
                <td className="tnum py-2 text-right text-ink-muted">{minutesToHoursLabel(row.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

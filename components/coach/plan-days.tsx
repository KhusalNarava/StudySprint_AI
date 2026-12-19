import { ExternalLink } from "lucide-react";
import { SubjectChip } from "@/components/history/subject-chip";
import { ICON_STROKE } from "@/components/system/icons";
import { buttonClasses } from "@/components/ui/button";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { PlanDayResult } from "@/lib/ai/schemas";
import { formatDisplayDate } from "@/lib/date";
import type { SubjectColorMap } from "@/lib/subject-color";
import type { StudyMethod } from "@/lib/types";
import { youtubeSearchUrl } from "./youtube";

const METHOD_LABEL: Record<StudyMethod, string> = {
  rebuild: "Rebuild with worked examples",
  guided_practice: "Targeted practice",
  focused_drill: "Focused drill",
  timed_recall: "Timed recall",
};

function deliverableFor(method: StudyMethod, topic: string): string {
  const name = topic && topic !== "Revision" ? topic : "this block";
  if (method === "rebuild") return `Deliverable: redo one worked example on ${name}.`;
  if (method === "timed_recall") return `Deliverable: a timed closed-book recall of ${name}.`;
  return `Deliverable: a marked practice set on ${name}.`;
}

export function planMinutes(days: readonly PlanDayResult[]): number {
  return days.reduce((sum, day) => sum + day.items.reduce((inner, item) => inner + item.minutes, 0), 0);
}

/** Day by day: subject, minutes, one reason each, and a YouTube search link when there is a query. */
export function PlanDays({ days, colors }: { days: readonly PlanDayResult[]; colors?: SubjectColorMap }) {
  if (days.length === 0) {
    return <p className="text-sm text-ink-subtle">No study blocks are planned in this plan.</p>;
  }
  return (
    <ol className="flex flex-col divide-y divide-line">
      {days.map((day) => (
        <li key={day.date} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-semibold text-ink">{formatDisplayDate(day.date)}</p>
            <p className="tnum text-xs text-ink-subtle">{planMinutes([day])} min</p>
          </div>
          <ul className="mt-2 flex flex-col gap-3">
            {day.items.map((item, index) => (
              <li key={`${item.subject}-${item.topic}-${index}`} className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <SubjectChip subject={item.subject} colors={colors} />
                  <span className="tnum text-sm font-semibold text-ink">{item.minutes} min</span>
                  <span className="text-xs text-ink-subtle">{METHOD_LABEL[item.method]}</span>
                </div>
                <p className="wrap-anywhere text-sm text-ink">{deliverableFor(item.method, item.topic)}</p>
                {item.topic ? <p className="wrap-anywhere text-sm text-ink-muted">{item.topic}</p> : null}
                <p className="wrap-anywhere text-sm text-ink-muted">{item.reason}</p>
                {item.youtubeSearchQuery ? (
                  <a
                    href={youtubeSearchUrl(item.youtubeSearchQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses("ghost", "sm", "-ml-2.5 h-auto w-fit max-w-full justify-start py-1.5 text-left text-accent")}
                  >
                    <span className="wrap-anywhere">Search YouTube: {item.youtubeSearchQuery}</span>
                    <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
                    <ExternalLink aria-hidden className="size-3.5" strokeWidth={ICON_STROKE} />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

"use client";

import { BarChart3, CalendarRange, RotateCcw, Target } from "lucide-react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, useFieldControl } from "@/components/ui/field";
import { controlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import {
  analyticsWindow,
  confidenceTrajectory,
  effortConfidenceMatrix,
  revisionFreshness,
  subjectStats,
} from "@/lib/analytics";
import { generateInsights, insightsEmptyReason } from "@/lib/insights";
import { groupBySubject } from "@/lib/selectors";
import { formatTime, formatWindowSentence } from "./format";
import { FreshnessSection } from "./freshness-section";
import { HowItWorks } from "./how-it-works";
import { InsightsSection } from "./insights-section";
import { MatrixSection } from "./matrix-section";
import { SectionEmpty } from "./section-parts";
import { TrajectorySection } from "./trajectory-section";

/** The windows a student can pick. A stored value that is not in this list is added to it. */
export const WINDOW_CHOICES: readonly number[] = [7, 14, 30, 60, 90];

function AnalyticsSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your analytics</VisuallyHidden>
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 sm:w-2/3" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Skeleton className="col-span-2 h-24 sm:col-span-1" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72" />
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </div>
  );
}

function WindowSelect({
  value,
  choices,
  onChange,
}: {
  value: number;
  choices: readonly number[];
  onChange: (days: number) => void;
}) {
  const field = useFieldControl();
  return (
    <select
      {...field}
      name="analyticsWindowDays"
      className={controlClasses}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {choices.map((days) => (
        <option key={days} value={days}>
          Last {days} days
        </option>
      ))}
    </select>
  );
}

/**
 * Numerals large, units small ("4 h 10 min" shows 4 and 10 big). The text reads the same:
 * the pieces are joined with no change to the characters.
 */
function Figure({ value }: { value: string }) {
  return (
    <>
      {value.split(/(\d+(?:\.\d+)?)/).map((part, index) =>
        part === "" ? null : /^\d/.test(part) ? (
          <span key={index}>{part}</span>
        ) : (
          <span key={index} className="text-base font-medium text-ink-subtle">
            {part}
          </span>
        ),
      )}
    </>
  );
}

function SummaryItem({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <Card padding="sm" className={cn("flex flex-col gap-1 sm:p-5", className)}>
      <dt className="eyebrow">{label}</dt>
      <dd className="tnum text-2xl font-semibold text-ink sm:text-3xl">
        <Figure value={value} />
      </dd>
    </Card>
  );
}

/** What the page will show, as quiet outlines, so an empty Analytics view says what to expect. */
function PreviewRow() {
  const items = [
    { icon: Target, title: "Where your time goes", text: "Subjects placed by time studied and confidence, in plain groups." },
    { icon: RotateCcw, title: "What may need a revisit", text: "An estimate of how fresh each subject is, with one tap to revise." },
    { icon: CalendarRange, title: "How it is moving", text: "Confidence over your latest sessions, and short notes from your own records." },
  ];
  return (
    <ul aria-label="What this page will show" className="grid gap-3 md:grid-cols-3">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex min-w-0 gap-3 rounded-lg border border-line bg-surface p-4">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-3 text-ink-subtle">
            <Icon aria-hidden className="size-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{title}</p>
            <p className="mt-0.5 text-xs text-ink-subtle">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Pro Analytics and Insights (PRD 9). Every number comes from lib/analytics and lib/insights. */
export function AnalyticsView() {
  const { hydrated, today } = useStudy();
  // `today` is "" until saved data has loaded, and a date cannot be worked out before then.
  if (!hydrated || today === "") return <AnalyticsSkeleton />;
  return <AnalyticsContent today={today} />;
}

function AnalyticsContent({ today }: { today: string }) {
  const { state, dispatch } = useStudy();
  const { openNew } = useEntryDialog();
  const data = useDataActions();

  if (state.sessions.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <EmptyState
          icon={BarChart3}
          title="No study entries to analyse yet"
          description="Analytics are worked out from your own study entries. Add your first session, or load fictional sample data to see how this page works."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => openNew()}>Add your first session</Button>
              <Button variant="secondary" onClick={data.requestLoadSample}>
                Load sample data
              </Button>
            </div>
          }
        />
        <PreviewRow />
        {data.dialogs}
      </div>
    );
  }

  const days = state.preferences.analyticsWindowDays;
  const reportWindow = analyticsWindow(today, days);
  const windowSentence = formatWindowSentence(reportWindow);
  const stats = subjectStats(state.sessions, today, reportWindow.days);
  const totalMinutes = stats.reduce((sum, item) => sum + item.minutes, 0);
  const totalSessions = stats.reduce((sum, item) => sum + item.sessions, 0);
  const matrix = effortConfidenceMatrix(state.sessions, today, reportWindow.days);
  const freshness = revisionFreshness(state.sessions, today);
  const trajectories = confidenceTrajectory(state.sessions, today, reportWindow.days);
  const cards = generateInsights(state, today);
  const emptyReason = insightsEmptyReason(state, today);
  const subjectNames = new Map(groupBySubject(state.sessions).map((group) => [group.subjectKey, group.subject]));
  const choices = WINDOW_CHOICES.includes(reportWindow.days)
    ? WINDOW_CHOICES
    : [...WINDOW_CHOICES, reportWindow.days].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-8">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      <section aria-labelledby="analytics-window-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="analytics-window-heading" className="text-lg font-semibold text-ink">
              Reporting window
            </h2>
            <p aria-live="polite" className="tnum text-sm text-ink-subtle">
              {windowSentence}
            </p>
            <HowItWorks>
              <p>
                The summary, the chart and the trajectory use this window. Revision freshness uses all of your history, and
                insights use the last 30 days.
              </p>
            </HowItWorks>
          </div>
          <Field label="Change window" className="w-full sm:w-52 lg:mr-88">
            <WindowSelect
              value={reportWindow.days}
              choices={choices}
              onChange={(next) => dispatch({ type: "SET_PREFERENCES", patch: { analyticsWindowDays: next } })}
            />
          </Field>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SummaryItem label="Time studied" value={formatTime(totalMinutes)} className="col-span-2 sm:col-span-1" />
          <SummaryItem label="Sessions" value={String(totalSessions)} />
          <SummaryItem label="Subjects" value={String(stats.length)} />
        </dl>
        {totalSessions === 0 ? (
          <SectionEmpty icon={CalendarRange}>
            <p>You have no sessions in this window. Choose a longer window to see earlier entries, or add a new one.</p>
          </SectionEmpty>
        ) : null}
      </section>

      <MatrixSection matrix={matrix} windowSentence={windowSentence} />
      {/* Two lists side by side on a wide screen, stacked on a phone. */}
      <div className="grid min-w-0 items-start gap-8 xl:grid-cols-2">
        <FreshnessSection freshness={freshness} onRevise={(subject) => openNew({ subject })} />
        <TrajectorySection trajectories={trajectories} windowSentence={windowSentence} />
      </div>
      <InsightsSection cards={cards} emptyReason={emptyReason} subjectNames={subjectNames} />
      {data.dialogs}
    </div>
  );
}

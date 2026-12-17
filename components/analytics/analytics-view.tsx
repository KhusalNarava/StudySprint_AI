"use client";

import { BarChart3 } from "lucide-react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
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
import { InsightsSection } from "./insights-section";
import { MatrixSection } from "./matrix-section";
import { TrajectorySection } from "./trajectory-section";

/** The windows a student can pick. A stored value that is not in this list is added to it. */
export const WINDOW_CHOICES: readonly number[] = [7, 14, 30, 60, 90];

function AnalyticsSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your analytics</VisuallyHidden>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
        <Skeleton className="h-32" />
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

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="tnum mt-0.5 text-lg font-semibold text-ink">{value}</dd>
    </div>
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
          description="Analytics are worked out from your own study entries. Add your first entry, or load fictional sample data to see how this page works."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => openNew()}>Add your first study entry</Button>
              <Button variant="secondary" onClick={data.requestLoadSample}>
                Load sample data
              </Button>
            </div>
          }
        />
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
    <div className="flex flex-col gap-6">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      <section aria-labelledby="analytics-window-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 id="analytics-window-heading" className="font-serif text-xl font-semibold text-ink">
              Reporting window
            </h2>
            <p aria-live="polite" className="tnum mt-1 text-base font-medium text-ink">
              {windowSentence}
            </p>
            <p className="mt-1 max-w-prose text-sm text-ink-muted">
              The summary, the chart and the trajectory use this window. Revision freshness uses all of your history, and
              insights use the last 30 days.
            </p>
          </div>
          <Field label="Change window" className="w-full sm:w-52">
            <WindowSelect
              value={reportWindow.days}
              choices={choices}
              onChange={(next) => dispatch({ type: "SET_PREFERENCES", patch: { analyticsWindowDays: next } })}
            />
          </Field>
        </div>

        <dl className="grid gap-3 sm:grid-cols-3">
          <SummaryItem label="Time studied" value={formatTime(totalMinutes)} />
          <SummaryItem label="Sessions" value={String(totalSessions)} />
          <SummaryItem label="Subjects" value={String(stats.length)} />
        </dl>
        {totalSessions === 0 ? (
          <p className="max-w-prose text-sm text-ink-muted">
            You have no sessions in this window. Choose a longer window to see earlier entries, or add a new one.
          </p>
        ) : null}
      </section>

      <MatrixSection matrix={matrix} windowSentence={windowSentence} />
      <FreshnessSection freshness={freshness} onRevise={(subject) => openNew({ subject })} />
      <TrajectorySection trajectories={trajectories} windowSentence={windowSentence} />
      <InsightsSection cards={cards} emptyReason={emptyReason} subjectNames={subjectNames} />

      {data.dialogs}
    </div>
  );
}

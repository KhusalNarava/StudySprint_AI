"use client";

import { BarChart3, CalendarRange, RotateCcw, Target } from "lucide-react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Stagger } from "@/components/system/motion";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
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
import { sessionSubjectColors } from "@/lib/subject-color";
import { buildTakeaways, withoutInsightRepeats } from "@/lib/takeaways";
import { formatTime, formatWindowSentence, plural } from "./format";
import { FreshnessSection } from "./freshness-section";
import { InsightsSection } from "./insights-section";
import { MatrixSection } from "./matrix-section";
import { SyllabusCard } from "./syllabus/syllabus-card";
import { TakeawaysStrip } from "./takeaways-strip";
import { TrajectorySection } from "./trajectory-section";

/** The windows a student can pick. A stored value that is not in this list is added to it. */
export const WINDOW_CHOICES: readonly number[] = [7, 14, 30, 90];

function AnalyticsSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your analytics</VisuallyHidden>
      <div className="flex flex-col gap-section">
        <Skeleton className="h-32" />
        <Skeleton className="h-44" />
        <Skeleton className="h-96" />
        <div className="grid gap-section xl:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    </div>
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
          <span key={index} className="text-sm font-medium text-ink-subtle sm:text-base">
            {part}
          </span>
        ),
      )}
    </>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 first:pl-0 last:pr-0">
      <dt className="eyebrow">{label}</dt>
      <dd className="hero-number tnum whitespace-nowrap text-xl font-semibold text-ink sm:text-3xl">
        <Figure value={value} />
      </dd>
    </div>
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
    <ul aria-label="What this page will show" className="grid gap-4 md:grid-cols-3">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex min-w-0 gap-3 rounded-lg border border-dashed border-line-hover p-4">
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

/** Pro Analytics and Insights (PRD 9). Every number comes from lib/analytics, lib/insights and lib/takeaways. */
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
      <div className="flex flex-col gap-section">
        <EmptyState
          icon={BarChart3}
          title="No sessions to analyse yet"
          description="Analytics are worked out from your own sessions. Add your first session, or load fictional sample data to see how this page works."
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
  const takeaways = withoutInsightRepeats(buildTakeaways(state, today), cards);
  const colors = sessionSubjectColors(state.sessions);
  const subjectNames = new Map(groupBySubject(state.sessions).map((group) => [group.subjectKey, group.subject]));
  const choices = WINDOW_CHOICES.includes(reportWindow.days)
    ? WINDOW_CHOICES
    : [...WINDOW_CHOICES, reportWindow.days].sort((a, b) => a - b);

  // Section order, top to bottom: Takeaways, Reporting window, Effort vs. confidence,
  // Revision freshness + Confidence trend, Insights, Syllabus & Chapters.
  return (
    <div className="flex flex-col gap-section">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      <Stagger className="flex flex-col gap-section">
        {takeaways.length > 0 ? (
          <TakeawaysStrip takeaways={takeaways} subjectNames={subjectNames} onAct={(subject) => openNew(subject ? { subject } : undefined)} />
        ) : null}

        <SectionCard
          title="Reporting window"
          headline={windowSentence}
          infoLabel="How the window is used"
          info="The summary, the chart and the trend use this window. Revision freshness uses all of your history, and insights use the last 30 days."
          controls={
            <SegmentedControl
              aria-label="Change window"
              size="sm"
              value={String(reportWindow.days)}
              options={choices.map((choice) => ({ value: String(choice), label: `${choice}D` }))}
              onValueChange={(next) => dispatch({ type: "SET_PREFERENCES", patch: { analyticsWindowDays: Number(next) } })}
            />
          }
          lift={false}
        >
          <dl className="grid grid-cols-3 divide-x divide-line">
            <SummaryItem label="Time studied" value={formatTime(totalMinutes)} />
            <SummaryItem label="Sessions" value={String(totalSessions)} />
            <SummaryItem label="Subjects" value={String(stats.length)} />
          </dl>
          <p role="status" className="sr-only">
            Showing {plural(totalSessions, "session")} from the last {reportWindow.days} days.
          </p>
          {totalSessions === 0 ? (
            <p className="mt-4 text-sm text-ink-subtle">
              You have no sessions in this window. Choose a longer window to see earlier sessions, or log a new one.
            </p>
          ) : null}
        </SectionCard>

        <MatrixSection matrix={matrix} colors={colors} />

        {/* Two cards side by side on a wide screen, stacked on a phone. */}
        <div className="grid min-w-0 gap-section xl:grid-cols-2">
          <FreshnessSection freshness={freshness} onRevise={(subject) => openNew({ subject })} colors={colors} />
          <TrajectorySection trajectories={trajectories} windowSentence={windowSentence} colors={colors} />
        </div>

        <InsightsSection cards={cards} emptyReason={emptyReason} subjectNames={subjectNames} />

        <SyllabusCard today={today} />
      </Stagger>
      {data.dialogs}
    </div>
  );
}

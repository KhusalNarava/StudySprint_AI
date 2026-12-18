"use client";

import { BarChart3, Bell, LayoutDashboard, Plus, Target } from "lucide-react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { ExamCard } from "@/components/exam/exam-card";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { minutesBySubject, weakestSubject, weeklyLoggedMinutes } from "@/lib/selectors";
import { AlertList } from "./alert-list";
import { SectionCard } from "./section-card";
import { SubjectTimeChart } from "./subject-time-chart";
import { LastSevenDaysCard, WINDOW_NOTE, WeakestSubjectCard } from "./summary-cards";
import { WeeklyGoalCard } from "./weekly-goal-card";

function WorkspaceSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your study workspace</VisuallyHidden>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-11 w-48" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Skeleton className="h-44 md:col-span-2 lg:col-span-1" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </div>
  );
}

const PREVIEW_POINTS = [
  { icon: Target, text: "A weekly goal ring that fills as you log time." },
  { icon: Bell, text: "Calm reminders when a subject has been quiet." },
  { icon: BarChart3, text: "Study time per subject, with your confidence." },
] as const;

/** The first thing a new student sees: one clear action, the sample-data option, and what comes next. */
function WorkspaceEmpty({ onAdd, onLoadSample }: { onAdd: () => void; onLoadSample: () => void }) {
  return (
    <div className="flex animate-fade-in flex-col items-center gap-6 rounded-xl border border-line-hover bg-surface-2 px-5 py-10 text-center shadow-card sm:px-8 sm:py-14">
      <span className="inline-flex size-12 items-center justify-center rounded-lg border border-line-hover bg-surface-3 text-accent shadow-card">
        <LayoutDashboard aria-hidden className="size-6" strokeWidth={1.75} />
      </span>
      <div className="flex max-w-xl flex-col gap-2">
        <h2 className="text-2xl font-semibold text-ink">No study entries yet</h2>
        <p className="text-base text-ink-muted">
          Add your first session to see your weekly progress, alerts and subject totals, or load fictional sample data to see how the app works.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="lg" onClick={onAdd}>
          <Plus aria-hidden className="size-5" />
          Add your first session
        </Button>
        <Button size="lg" variant="secondary" onClick={onLoadSample}>
          Load sample data
        </Button>
      </div>
      <ul className="mt-2 grid w-full max-w-3xl gap-3 border-t border-line pt-6 text-left sm:grid-cols-3">
        {PREVIEW_POINTS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 text-sm text-ink-subtle">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The default view: log a session, weekly progress, smart alerts, subject time, weakest subject, exam. */
export function WorkspaceView() {
  const { state, hydrated, today } = useStudy();
  const { openNew } = useEntryDialog();
  const data = useDataActions();

  if (!hydrated) return <WorkspaceSkeleton />;

  const hasEntries = state.sessions.length > 0;
  const subjectRows = minutesBySubject(state.sessions, today);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      {hasEntries ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-x-4">
            <p className="min-w-0 flex-1 text-sm text-ink-subtle">{WINDOW_NOTE}</p>
            {/* The shell header carries "Log a session" from sm up (a plus icon only below that), so the page keeps one button for the phone. */}
            <Button size="lg" className="w-full sm:hidden" onClick={() => openNew()}>
              <Plus aria-hidden className="size-5" />
              Log a session
            </Button>
          </div>

          {/* The weekly goal is the hero. The two small cards sit beside it on a laptop and below it on a phone, each only as tall as its text. */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-5">
            <WeeklyGoalCard hasEntries />
            <div className="grid content-start gap-4 md:grid-cols-2 lg:grid-cols-1 lg:gap-5">
              <LastSevenDaysCard minutes={weeklyLoggedMinutes(state.sessions, today)} />
              <WeakestSubjectCard weakest={weakestSubject(state.sessions, today)} />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
            <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
              <section aria-labelledby="alerts-heading" className="flex flex-col gap-3">
                <h2 id="alerts-heading" className="flex items-center gap-2 text-sm font-medium text-ink-muted">
                  <Bell aria-hidden className="size-4 text-ink-subtle" strokeWidth={1.75} />
                  Alerts
                </h2>
                <AlertList />
              </section>
              <ExamCard />
            </div>

            <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
              <SectionCard title="Study time per subject" icon={BarChart3}>
                {subjectRows.length > 0 ? (
                  <SubjectTimeChart rows={subjectRows} />
                ) : (
                  <p className="text-sm text-ink-subtle">
                    No study time in the last 7 days yet. Log a session to see it here.
                  </p>
                )}
              </SectionCard>
            </div>
          </div>
        </>
      ) : (
        <>
          <WorkspaceEmpty onAdd={() => openNew()} onLoadSample={data.requestLoadSample} />
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <WeeklyGoalCard hasEntries={false} />
            <ExamCard />
          </div>
        </>
      )}

      <p className="text-center text-xs text-ink-subtle">
        Your entries are stored in this browser on this device, not in an account.
      </p>
      {data.dialogs}
    </div>
  );
}
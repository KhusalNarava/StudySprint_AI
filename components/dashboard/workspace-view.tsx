"use client";

import { LayoutDashboard, Plus } from "lucide-react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { ExamCard } from "@/components/exam/exam-card";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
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
        <Skeleton className="h-32" />
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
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
    <div className="flex flex-col gap-4">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}

      {hasEntries ? (
        <>
          <div>
            <Button size="lg" onClick={() => openNew()}>
              <Plus aria-hidden className="size-5" />
              Log a session
            </Button>
          </div>

          <p className="text-sm text-ink-muted">{WINDOW_NOTE}</p>

          <WeeklyGoalCard hasEntries />

          <section aria-labelledby="alerts-heading" className="flex flex-col gap-3">
            <h2 id="alerts-heading" className="font-serif text-lg font-semibold text-ink">
              Alerts
            </h2>
            <AlertList />
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <LastSevenDaysCard minutes={weeklyLoggedMinutes(state.sessions, today)} />
            <WeakestSubjectCard weakest={weakestSubject(state.sessions, today)} />
          </div>

          <SectionCard title="Study time per subject">
            {subjectRows.length > 0 ? (
              <SubjectTimeChart rows={subjectRows} />
            ) : (
              <p className="text-sm text-ink-muted">
                No study time in the last 7 days yet. Log a session to see it here.
              </p>
            )}
          </SectionCard>
        </>
      ) : (
        <>
          <EmptyState
            icon={LayoutDashboard}
            title="No study entries yet"
            description="Add your first study entry to see your weekly progress, alerts and subject totals, or load fictional sample data to see how the app works."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => openNew()}>Add your first session</Button>
                <Button variant="secondary" onClick={data.requestLoadSample}>
                  Load sample data
                </Button>
              </div>
            }
          />
          <WeeklyGoalCard hasEntries={false} />
        </>
      )}

      <ExamCard />

      <p className="text-sm text-ink-muted">
        Your entries are stored in this browser on this device, not in an account.
      </p>
      {data.dialogs}
    </div>
  );
}

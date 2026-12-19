"use client";

import { ExamCard } from "@/components/exam/exam-card";
import { SampleBanner, useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import { Stagger } from "@/components/system/motion";
import { InfoPopover } from "@/components/system/info-popover";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { dailyMinutesLast7 } from "@/lib/chart-data";
import { weakestSubject, weeklyLoggedMinutes } from "@/lib/selectors";
import { AlertList } from "./alert-list";
import { StudyTimeCard } from "./subject-time-chart";
import { LastSevenDaysCard, WeakestSubjectCard } from "./summary-cards";
import { TodayCard } from "./today-card";
import { WeeklyGoalCard } from "./weekly-goal-card";
import { WeeklyHitBanner } from "./weekly-banner";

function WorkspaceSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading your study workspace</VisuallyHidden>
      <div className="flex flex-col gap-6 lg:gap-8">
        <Skeleton className="h-56" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

const ALERTS_INFO =
  "Alerts come from your saved sessions: a subject you have not studied for 3 days or more, the subject with your lowest confidence, and how close you are to your weekly goal.";

/**
 * "What should I do today?" Today card first, then weekly progress, study time per subject and alerts.
 * The one primary action ("Log a session") is in the header; the Today card repeats it as its next step.
 */
export function WorkspaceView() {
  const { state, hydrated, today } = useStudy();
  const data = useDataActions();

  if (!hydrated) return <WorkspaceSkeleton />;

  const hasEntries = state.sessions.length > 0;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {data.sampleCount > 0 ? <SampleBanner onRemove={data.requestRemoveSample} /> : null}
      <WeeklyHitBanner />

      <Stagger className="flex flex-col gap-6 lg:gap-8">
        <TodayCard hasEntries={hasEntries} onLoadSample={data.requestLoadSample} />

        {hasEntries ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            <WeeklyGoalCard hasEntries />
            <LastSevenDaysCard
              minutes={weeklyLoggedMinutes(state.sessions, today)}
              days={dailyMinutesLast7(state.sessions, today)}
            />
            <div className="sm:col-span-2 lg:col-span-1">
              <WeakestSubjectCard weakest={weakestSubject(state.sessions, today)} />
            </div>
          </div>
        ) : null}

        {hasEntries ? <StudyTimeCard sessions={state.sessions} today={today} /> : null}

        <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-6">
          {hasEntries ? (
            <section aria-labelledby="alerts-heading" className="flex min-w-0 flex-col gap-3">
              <div className="flex items-center gap-1">
                <h2 id="alerts-heading" className="text-base font-semibold text-ink">
                  Alerts
                </h2>
                <InfoPopover label="How alerts work" align="start">
                  {ALERTS_INFO}
                </InfoPopover>
              </div>
              <AlertList />
            </section>
          ) : (
            <WeeklyGoalCard hasEntries={false} />
          )}
          <ExamCard />
        </div>
      </Stagger>

      <p className="text-center text-xs text-ink-subtle">
        Your sessions are stored in this browser on this device, not in an account.
      </p>
      {data.dialogs}
    </div>
  );
}

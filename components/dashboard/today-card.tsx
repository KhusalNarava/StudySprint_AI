"use client";

import { Flame, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { useStudy } from "@/components/providers/study-provider";
import { ICON_STROKE } from "@/components/system/icons";
import { AnimatedRing, CountUp, DrawCheck } from "@/components/system/motion";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { NEW_SESSION_LABEL } from "@/lib/labels";
import {
  MAX_DAILY_GOAL,
  MIN_DAILY_GOAL,
  currentStreak,
  dailyGoalMet,
  loadDailyGoal,
  saveDailyGoal,
  subjectsStudiedToday,
} from "@/lib/consistency";

const INFO =
  "Counts the different subjects you logged a session for today. Only sessions dated today count, so older or backdated sessions do not. Your streak is the number of days in a row you reached the daily goal. Change the goal from 1 to 5 subjects.";

export function subjectsPhrase(count: number, goal: number): string {
  return `${count} of ${goal} ${goal === 1 ? "subject" : "subjects"} today`;
}

/** The first card of the workspace: today's goal, the streak and the one next action. */
export function TodayCard({ hasEntries, onLoadSample }: { hasEntries: boolean; onLoadSample: () => void }) {
  const { state, today } = useStudy();
  const { openNew } = useEntryDialog();
  // The card only mounts after saved data has loaded, so reading storage here cannot mismatch the server HTML.
  const [goal, setGoal] = useState(() => loadDailyGoal());

  const studied = subjectsStudiedToday(state.sessions, today);
  const met = dailyGoalMet(studied, goal);
  const streak = currentStreak(state.sessions, today, goal);
  const remaining = Math.max(goal - studied, 0);
  // Past the goal the card still reads "1 of 1", never "2 of 1".
  const shown = Math.min(studied, goal);

  function changeGoal(next: number) {
    if (next < MIN_DAILY_GOAL || next > MAX_DAILY_GOAL) return;
    if (saveDailyGoal(next).ok) setGoal(next);
  }

  const headline = met
    ? "Today's goal complete"
    : hasEntries
      ? `${remaining} more ${remaining === 1 ? "subject" : "subjects"} to reach today's goal`
      : "Log your first session to start your streak.";

  return (
    <SectionCard
      title="Today"
      headline={<span role="status">{headline}</span>}
      info={INFO}
      infoLabel="How today's goal works"
      footer={
        <>
          <Button variant={met ? "secondary" : "primary"} onClick={() => openNew()}>
            <Plus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
            {met ? "Add another session" : NEW_SESSION_LABEL}
          </Button>
          {!hasEntries ? (
            <Button variant="secondary" onClick={onLoadSample}>
              Load sample data
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 sm:gap-x-8">
        <AnimatedRing progress={goal > 0 ? studied / goal : 0} size={6} thickness={3.5} tone={met ? "success" : "accent"}>
          {met ? (
            <DrawCheck className="size-9 text-success" />
          ) : (
            <CountUp value={studied} className="text-3xl font-semibold text-ink" />
          )}
        </AnimatedRing>
        <div className="min-w-0 flex-1 basis-48">
          <p className="tnum text-2xl font-semibold text-ink">{subjectsPhrase(shown, goal)}</p>
          <p className={cn("mt-1 flex items-center gap-1.5 text-sm", streak > 0 ? "text-warning" : "text-ink-subtle")}>
            <Flame aria-hidden className="size-4 shrink-0" strokeWidth={ICON_STROKE} />
            <span className="text-ink-muted">
              {streak > 0 ? `${streak} ${streak === 1 ? "day" : "days"} in a row` : "No streak yet"}
            </span>
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span id="daily-goal-label" className="text-sm text-ink-subtle">
              Daily goal
            </span>
            <div role="group" aria-labelledby="daily-goal-label" className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                aria-label="Lower daily goal"
                disabled={goal <= MIN_DAILY_GOAL}
                onClick={() => changeGoal(goal - 1)}
              >
                <Minus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
              </Button>
              <span aria-live="polite" className="tnum min-w-16 text-center text-sm font-medium text-ink">
                {goal} {goal === 1 ? "subject" : "subjects"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Raise daily goal"
                disabled={goal >= MAX_DAILY_GOAL}
                onClick={() => changeGoal(goal + 1)}
              >
                <Plus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

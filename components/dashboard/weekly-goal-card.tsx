"use client";

import { Target } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import { useToast } from "@/components/ui/toast";
import { minutesToHoursLabel, validateWeeklyGoalHours } from "@/lib/schemas";
import { weeklyProgress } from "@/lib/selectors";
import { SectionCard } from "./section-card";

// The goal is stored in minutes. The field shows hours, to at most two decimals.
function hoursText(minutes: number): string {
  return String(Math.round((minutes / 60) * 100) / 100);
}

/**
 * The weekly goal as the focal point of the workspace: a large ring beside the number that
 * matters, hours studied this week. The ring is a progress bar for assistive technology (same
 * name and value text as before). The arc fills from empty on first show; reduced motion shows it at once.
 */
function GoalRing({
  percent,
  valueText,
  loggedLabel,
  goalLabel,
  met,
  children,
}: {
  percent: number;
  valueText: string;
  loggedLabel: string;
  goalLabel: string;
  met: boolean;
  children?: ReactNode;
}) {
  const labelId = useId();
  const arcRef = useRef<SVGCircleElement>(null);
  const clamped = Math.min(Math.max(Number.isFinite(percent) ? percent : 0, 0), 100);

  // The arc is drawn empty, then set to its value here, so the CSS transition has a start point.
  useEffect(() => {
    const arc = arcRef.current;
    if (!arc) return;
    void arc.getBoundingClientRect();
    arc.style.strokeDashoffset = String(100 - clamped);
  }, [clamped]);

  return (
    <div className="flex min-w-0 items-center gap-4 sm:gap-8">
      <div
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        aria-valuetext={valueText}
        className="relative size-32 shrink-0 sm:size-44"
      >
        <svg viewBox="0 0 40 40" aria-hidden className="size-full -rotate-90">
          <circle cx="20" cy="20" r="17" fill="none" strokeWidth="2.5" className="stroke-surface-4" />
          <circle
            ref={arcRef}
            cx="20"
            cy="20"
            r="17"
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            style={{ strokeDashoffset: 100 }}
            className={cn(
              "transition-[stroke-dashoffset] duration-slow ease-out",
              met ? "stroke-success" : "stroke-accent",
            )}
          />
        </svg>
        <span aria-hidden className="tnum absolute inset-0 flex items-center justify-center text-2xl font-semibold text-ink sm:text-3xl">
          {Math.round(percent)}%
        </span>
      </div>
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-medium text-ink-muted">
          Studied this week
        </p>
        <p className="tnum mt-1 break-words text-3xl font-semibold text-ink md:text-display">{loggedLabel}</p>
        <p className="tnum mt-1 text-sm text-ink-subtle">of {goalLabel}</p>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </div>
  );
}const HERO_CLASSES =
  "h-full border-accent/30 shadow-[inset_0_1px_0_0_var(--edge-highlight),0_16px_48px_-20px_color-mix(in_srgb,var(--accent)_45%,transparent)] sm:p-6";

/** F5: the weekly goal, how far the last 7 days have come, and the control to change the goal. */
export function WeeklyGoalCard({ hasEntries }: { hasEntries: boolean }) {
  const { state, dispatch, today } = useStudy();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const changeRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusChange = useRef(false);

  // Move focus into the field when it opens, and back to "Change goal" when it closes.
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);
  useEffect(() => {
    if (focusChange.current && !editing) {
      changeRef.current?.focus();
      focusChange.current = false;
    }
  }, [editing]);

  const progress = weeklyProgress(state, today);
  const goalLabel = minutesToHoursLabel(progress.goalMinutes);
  const met = progress.loggedMinutes >= progress.goalMinutes;

  function open() {
    setText(hoursText(progress.goalMinutes));
    setError(undefined);
    setEditing(true);
  }

  function close() {
    setEditing(false);
    setError(undefined);
    focusChange.current = true;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateWeeklyGoalHours(text);
    if (!result.ok) {
      setError(result.errors.weeklyGoal ?? "Enter the weekly goal in hours.");
      inputRef.current?.focus();
      return;
    }
    dispatch({ type: "SET_WEEKLY_GOAL", minutes: result.data });
    toast({ title: `Weekly goal saved: ${minutesToHoursLabel(result.data)} per week`, tone: "success" });
    close();
  }

  return (
    <SectionCard
      title="Weekly goal"
      icon={Target}
      tone={hasEntries ? "raised" : "default"}
      // The one hero of the workspace: an accent hairline and a soft accent halo, both from tokens.
      className={hasEntries ? HERO_CLASSES : undefined}
    >
      {hasEntries ? (
        <GoalRing
          percent={progress.percent}
          valueText={`${minutesToHoursLabel(progress.loggedMinutes)} of ${goalLabel}`}
          loggedLabel={minutesToHoursLabel(progress.loggedMinutes)}
          goalLabel={goalLabel}
          met={met}
        >
          <p className="tnum text-sm text-ink-muted">
            {progress.percent}% of your goal.{" "}
            {met
              ? "Weekly goal reached."
              : `${minutesToHoursLabel(progress.remainingMinutes)} left to reach it.`}
          </p>
        </GoalRing>
      ) : null}

      {editing ? (
        <form
          noValidate
          onSubmit={submit}
          className={cn("flex flex-col gap-3 sm:max-w-sm", hasEntries && "mt-4 border-t border-line pt-4")}
        >
          <Field
            label="Weekly goal in hours"
            hint="For example 10 or 7.5. At most 168 hours."
            error={error}
          >
            <NumberInput
              ref={inputRef}
              name="weeklyGoal"
              inputMode="decimal"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(undefined);
              }}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Save goal</Button>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-3 gap-y-2",
            hasEntries && "mt-4 border-t border-line pt-4",
          )}
        >
          <p className="text-sm text-ink-muted">
            Goal: <span className="tnum font-medium text-ink">{goalLabel}</span> per week
          </p>
          <Button ref={changeRef} variant="secondary" onClick={open}>
            Change goal
          </Button>
        </div>
      )}
    </SectionCard>
  );
}
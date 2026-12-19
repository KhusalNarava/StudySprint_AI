"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { AnimatedRing, CountUp } from "@/components/system/motion";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { minutesToHoursLabel, validateWeeklyGoalHours } from "@/lib/schemas";
import { weeklyProgress } from "@/lib/selectors";

// The goal is stored in minutes. The field shows hours, to at most two decimals.
function hoursText(minutes: number): string {
  return String(Math.round((minutes / 60) * 100) / 100);
}

const INFO =
  "Adds up the minutes of every session from today and the 6 days before, and compares the total with your weekly goal. The goal is set in hours.";

/**
 * The weekly goal, compact: a small ring beside "5 h 8 min of 10 h". The ring is a progress bar for
 * assistive technology. The numbers count up and the ring sweeps when a new session is saved.
 */
export function WeeklyGoalCard({ hasEntries }: { hasEntries: boolean }) {
  const { state, dispatch, today } = useStudy();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const changeRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusChange = useRef(false);
  const labelId = useId();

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

  const headline = !hasEntries
    ? `Your goal is ${goalLabel} per week.`
    : met
      ? "Weekly goal reached."
      : `${minutesToHoursLabel(progress.remainingMinutes)} left to reach it.`;

  return (
    <SectionCard
      title="Weekly goal"
      headline={headline}
      info={INFO}
      infoLabel="How the weekly goal is calculated"
      footer={
        editing ? undefined : (
          <>
            <p className="mr-auto text-sm text-ink-muted">
              Goal: <span className="tnum font-medium text-ink">{goalLabel}</span> per week
            </p>
            <Button ref={changeRef} variant="secondary" size="sm" onClick={open}>
              Change goal
            </Button>
          </>
        )
      }
    >
      {hasEntries ? (
        <div className="flex items-center gap-4">
          <div
            role="progressbar"
            aria-labelledby={labelId}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(progress.percent, 100))}
            aria-valuetext={`${minutesToHoursLabel(progress.loggedMinutes)} of ${goalLabel}`}
            className="shrink-0"
          >
            <AnimatedRing progress={progress.percent / 100} size={4.5} thickness={4} tone={met ? "success" : "accent"}>
              <span aria-hidden className="tnum text-sm font-semibold text-ink">
                {Math.round(progress.percent)}%
              </span>
            </AnimatedRing>
          </div>
          <div className="min-w-0">
            <p id={labelId} className="text-xs font-medium text-ink-subtle">
              Studied this week
            </p>
            <p className="tnum mt-0.5 break-words text-xl font-semibold text-ink">
              <CountUp value={progress.loggedMinutes} format={minutesToHoursLabel} /> of {goalLabel}
            </p>
          </div>
        </div>
      ) : null}

      {editing ? (
        <form noValidate onSubmit={submit} className="flex flex-col gap-3 sm:max-w-sm">
          <Field label="Weekly goal in hours" hint="For example 10 or 7.5. At most 168 hours." error={error}>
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
      ) : null}
    </SectionCard>
  );
}

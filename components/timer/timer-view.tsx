"use client";

import { CheckCircle2, Pause, Play, Plus, RotateCcw, Square, Timer } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { useStudy } from "@/components/providers/study-provider";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { NumberInput, TextInput } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { MAX_SUBJECT_LENGTH, MAX_TOPIC_LENGTH } from "@/lib/schemas";
import { subjectSuggestions } from "@/lib/selectors";
import {
  MAX_TIMER_MINUTES,
  MIN_TIMER_MINUTES,
  PRESETS,
  canLogSession,
  createTimer,
  describeElapsed,
  elapsedMs,
  formatClockMs,
  isComplete,
  minutesForLog,
  pause,
  remainingMs,
  reset,
  resume,
  start,
  stop,
  tick,
  validateCustomMinutes,
  type TimerPhase,
  type TimerState,
} from "@/lib/timer";
import { readStoredTimer, writeStoredTimer } from "./timer-storage";

/** How often the screen re-reads the clock while running. The numbers come from timestamps, not from counting these. */
export const TICK_INTERVAL_MS = 250;

const MS_PER_MINUTE = 60_000;

/** How long the "Time is up" message stays, so a student who looked away can still log the session. */
export const COMPLETION_TOAST_DURATION_MS = 20_000;

// shortcut: a 15 minute chip is added here for display only; lib/timer PRESETS stays 25, 45, 60.
// Move 15 into PRESETS (and its test) if the product owner wants it everywhere.
const CHIP_PRESETS: readonly number[] = [15, ...PRESETS];

type LastAction = "started" | "paused" | "resumed" | "reset";

const ACTION_TEXT: Record<LastAction, string> = {
  started: "Timer started.",
  paused: "Timer paused.",
  resumed: "Timer resumed.",
  reset: "Timer reset.",
};

const PHASE_BADGE: Record<TimerPhase, { label: string; variant: BadgeVariant }> = {
  idle: { label: "Ready", variant: "neutral" },
  running: { label: "Running", variant: "accent" },
  paused: { label: "Paused", variant: "warning" },
  finished: { label: "Finished", variant: "success" },
};

function TimerSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading the focus timer</VisuallyHidden>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-5">
        <Skeleton className="h-96" />
        <div className="flex flex-col gap-4 lg:gap-5">
          <Skeleton className="h-40" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}

/** F5: the focus timer. Waits for saved data, then hands over to the panel. */
export function TimerView() {
  const { hydrated, clearEpoch } = useStudy();
  if (!hydrated) return <TimerSkeleton />;
  // Clear All gives a new key, so a timer already on screen starts again from the cleared data.
  return <TimerPanel key={clearEpoch} />;
}

function TimerPanel() {
  const { state, dispatch, today, now } = useStudy();
  const { openNew } = useEntryDialog();
  const { toast } = useToast();
  const preferences = state.focusTimer;
  const clock = useCallback(() => now().getTime(), [now]);

  // This panel only exists after saved data has loaded, so reading the tab's storage here is safe.
  const [timer, setTimer] = useState<TimerState>(
    () => readStoredTimer() ?? createTimer(preferences.presetMinutes),
  );
  const [nowMs, setNowMs] = useState(clock);
  const [customText, setCustomText] = useState(() => {
    const minutes = Math.round(timer.targetMs / MS_PER_MINUTE);
    return CHIP_PRESETS.includes(minutes) ? "" : String(minutes);
  });
  const [subject, setSubject] = useState(preferences.selectedSubject ?? "");
  const [topic, setTopic] = useState(preferences.selectedTopic ?? "");
  const [lastAction, setLastAction] = useState<LastAction | null>(null);
  const [handedOff, setHandedOff] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const customRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  // Keep a running timer across a refresh and across switching views.
  useEffect(() => {
    writeStoredTimer(timer);
  }, [timer]);

  // Only a running timer needs the clock. The interval and the listener are removed when it stops or the view closes.
  useEffect(() => {
    if (timer.phase !== "running") return;
    const refresh = () => {
      const current = clock();
      setTimer((previous) => tick(previous, current));
      setNowMs(current);
    };
    const id = window.setInterval(refresh, TICK_INTERVAL_MS);
    // A tab in the background may not run the interval; look at the clock again when it comes back.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [timer.phase, clock]);

  const phase = timer.phase;
  const elapsed = elapsedMs(timer, nowMs);
  const remaining = remainingMs(timer, nowMs);
  const completed = isComplete(timer, nowMs);
  const loggable = canLogSession(elapsed);
  const customCheck = customText.trim() === "" ? null : validateCustomMinutes(customText);
  const customError = customCheck && !customCheck.ok ? customCheck.error : null;
  const targetMinutes = Math.round(timer.targetMs / MS_PER_MINUTE);

  // Saves what the student chose (length, subject, topic) when they leave a field or start. Typing alone saves nothing.
  function saveDetails(extra: { lastUsedAt?: number } = {}) {
    const nextSubject = subject.trim() || undefined;
    const nextTopic = topic.trim() || undefined;
    if (
      extra.lastUsedAt === undefined &&
      targetMinutes === preferences.presetMinutes &&
      nextSubject === preferences.selectedSubject &&
      nextTopic === preferences.selectedTopic
    ) {
      return;
    }
    dispatch({
      type: "SET_FOCUS_TIMER_PREFERENCES",
      patch: { presetMinutes: targetMinutes, selectedSubject: nextSubject, selectedTopic: nextTopic, ...extra },
    });
  }

  function handleCustomChange(text: string) {
    setCustomText(text);
    // Text that is not a valid length falls back to the saved length, so the screen never shows a half-typed number as the length.
    const check = validateCustomMinutes(text);
    setTimer(createTimer(check.ok ? check.minutes : preferences.presetMinutes));
  }
  function handlePreset(minutes: number) {
    setCustomText("");
    setTimer(createTimer(minutes));
    dispatch({ type: "SET_FOCUS_TIMER_PREFERENCES", patch: { presetMinutes: minutes } });
  }

  function run(change: (previous: TimerState, atMs: number) => TimerState, action: LastAction) {
    const current = clock();
    setNowMs(current);
    setTimer((previous) => change(previous, current));
    setLastAction(action);
  }

  function handleStart() {
    if (customError) {
      customRef.current?.focus();
      return;
    }
    saveDetails({ lastUsedAt: clock() });
    setHandedOff(false);
    run(start, "started");
  }

  function handleStop() {
    const current = clock();
    setNowMs(current);
    setTimer((previous) => stop(previous, current));
  }

  function doReset() {
    setHandedOff(false);
    run((previous) => reset(previous), "reset");
  }

  function handleReset() {
    // Time that could still become an entry is not kept anywhere else, so ask before discarding it.
    if (loggable && !handedOff) setConfirmingReset(true);
    else doReset();
  }

  function handleLog() {
    saveDetails();
    setHandedOff(true);
    openNew({
      subject: subject.trim() || undefined,
      topic: topic.trim() || undefined,
      minutes: minutesForLog(elapsed),
      date: today,
    });
  }

  // The one main button keeps its place in the page, so keyboard focus stays on it as its job changes.
  let primaryLabel = "Start";
  let primaryAction = handleStart;
  if (phase === "running") {
    primaryLabel = "Pause";
    primaryAction = () => run(pause, "paused");
  } else if (phase === "paused") {
    primaryLabel = "Resume";
    primaryAction = () => run(resume, "resumed");
  } else if (phase === "finished") {
    primaryLabel = loggable ? "Log this session" : "Reset";
    primaryAction = loggable ? handleLog : handleReset;
  }

  // Announced politely, and only when the state changes. The ticking numbers are never announced.
  const announcement =
    phase === "finished"
      ? completed
        ? `Finished. You focused for ${describeElapsed(elapsed)}.`
        : `Stopped. You focused for ${describeElapsed(elapsed)}.`
      : lastAction
        ? ACTION_TEXT[lastAction]
        : "";

  const badge = PHASE_BADGE[phase];
  const setupLocked = phase !== "idle";

  const clampedElapsed = Math.min(Math.max(elapsed, 0), timer.targetMs);
  // The ring starts full and drains: the dash offset is the share of time already used.
  const percent = timer.targetMs > 0 ? (clampedElapsed / timer.targetMs) * 100 : 0;
  const ringTone = phase === "paused" ? "stroke-warning" : completed ? "stroke-success" : "stroke-accent-solid";
  // Time ran out while this screen was open: a message with the one next step. It is only a shortcut to
  // the same handoff as the main button (the entry form opens prefilled; nothing is saved by itself).
  const logRef = useRef(handleLog);
  const previousPhase = useRef(phase);
  useEffect(() => {
    logRef.current = handleLog;
  });
  useEffect(() => {
    const before = previousPhase.current;
    previousPhase.current = phase;
    if (before !== "running" || phase !== "finished" || !completed || !loggable) return;
    toast({
      title: "Time is up",
      description: `You focused for ${describeElapsed(elapsed)}.`,
      tone: "success",
      duration: COMPLETION_TOAST_DURATION_MS,
      action: {
        label: "Log this session",
        altText: `Log this session: opens the entry form with ${minutesForLog(elapsed)} min filled in`,
        onAction: () => logRef.current(),
      },
    });
  }, [phase, completed, loggable, elapsed, toast]);

  const PrimaryIcon = phase === "running" ? Pause : phase === "finished" ? (loggable ? Plus : RotateCcw) : Play;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <p className="max-w-prose text-sm text-ink-subtle">
        The timer measures real time that has passed, even if this tab is in the background. It never saves anything
        by itself: when you finish you choose whether to log the session.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Card as="section" tone="raised" lift={false} aria-labelledby="timer-heading" className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="timer-heading" className="flex items-center gap-2 text-sm font-medium text-ink-muted">
                <Timer aria-hidden className="size-4 text-ink-subtle" strokeWidth={1.75} />
                Session timer
              </h2>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>

            <div className="relative mx-auto size-64 sm:size-72">
              <div
                role="progressbar"
                aria-label="Progress"
                aria-valuemin={0}
                aria-valuemax={timer.targetMs}
                aria-valuenow={clampedElapsed}
                aria-valuetext={`${formatClockMs(elapsed)} of ${formatClockMs(timer.targetMs, "nearest")}`}
                className="size-full"
              >
                <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90">
                  <circle cx="50" cy="50" r="46" fill="none" strokeWidth="3" className="stroke-surface-4" />
                  {/* A wide, faint copy of the arc under the crisp one gives the ring its soft accent tint.
                      Both only change a stroke dash (paint, no layout), a few times a second while running. */}
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill="none"
                    strokeWidth="9"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={percent}
                    className={cn("opacity-15 transition-[stroke-dashoffset,stroke] duration-base ease-linear", ringTone, percent >= 100 && "hidden")}
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill="none"
                    strokeWidth="3"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={percent}
                    className={cn("transition-[stroke-dashoffset,stroke] duration-base ease-linear", ringTone, percent >= 100 && "hidden")}
                  />
                </svg>
              </div>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
                <p className="eyebrow">Time left</p>
                <p className="num whitespace-nowrap text-display font-semibold text-ink">
                  {formatClockMs(remaining, "up")}
                </p>
              </div>
            </div>

            <div className="text-center">
              <p className="eyebrow">Elapsed</p>
              <p className="num text-lg font-semibold text-ink-muted">{formatClockMs(elapsed)}</p>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={primaryAction} className="min-w-40">
                <PrimaryIcon aria-hidden className="size-5" />
                {primaryLabel}
              </Button>
              {phase === "running" || phase === "paused" ? (
                <Button size="lg" variant="secondary" onClick={handleStop}>
                  <Square aria-hidden className="size-4" />
                  Stop and review
                </Button>
              ) : null}
              {phase === "running" || phase === "paused" || (phase === "finished" && loggable) ? (
                <Button size="lg" variant="secondary" onClick={handleReset}>
                  <RotateCcw aria-hidden className="size-4" />
                  Reset
                </Button>
              ) : null}
            </div>

            <VisuallyHidden role="status" aria-live="polite">
              {announcement}
            </VisuallyHidden>
          </Card>

          {phase === "finished" ? (
            <Card
              as="section"
              lift={false}
              aria-labelledby="timer-summary-heading"
              className="flex animate-rise-in flex-col gap-2"
            >
              <h2
                id="timer-summary-heading"
                className="flex items-center gap-2 text-sm font-medium text-ink-muted"
              >
                <CheckCircle2
                  aria-hidden
                  className={cn("size-4", completed ? "text-success" : "text-ink-subtle")}
                  strokeWidth={1.75}
                />
                Session summary
              </h2>
              <p className="text-base text-ink">
                {completed
                  ? `Time is up. You focused for ${describeElapsed(elapsed)}.`
                  : `You stopped early. You focused for ${describeElapsed(elapsed)} of ${targetMinutes} min.`}
              </p>
              {loggable ? (
                <p className="text-sm text-ink-subtle">
                  {handedOff
                    ? "The entry form opened with these details. The session is saved only if you press Save entry there. The timer stays here until you reset it."
                    : `Log this session opens the entry form with ${minutesForLog(elapsed)} min filled in. You review it, add your confidence and save it yourself.`}
                </p>
              ) : (
                <p className="text-sm text-ink-subtle">
                  Less than a minute was timed, so there is nothing to log. Reset the timer when you are ready to start
                  again.
                </p>
              )}
            </Card>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Card lift={false} className="flex flex-col gap-4">
            {setupLocked ? (
              <p className="text-sm text-ink-muted">
                Length: <span className="tnum font-medium text-ink">{targetMinutes} min</span>
              </p>
            ) : (
              <>
                <div role="group" aria-labelledby="timer-length-label" className="flex flex-col gap-2.5">
                  <span id="timer-length-label" className="text-sm font-medium text-ink-muted">
                    Length
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {CHIP_PRESETS.map((minutes) => {
                      const selected = customText.trim() === "" && targetMinutes === minutes;
                      return (
                        <Button
                          key={minutes}
                          variant="secondary"
                          aria-pressed={selected}
                          onClick={() => handlePreset(minutes)}
                          className={cn(
                            "num rounded-full",
                            selected &&
                              "border-accent bg-accent-soft text-accent-soft-ink hover:border-accent hover:bg-accent-soft",
                          )}
                        >
                          {minutes} min
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <Field
                  label="Custom length (minutes)"
                  hint={`Whole minutes, ${MIN_TIMER_MINUTES} to ${MAX_TIMER_MINUTES}. Leave empty to use a preset.`}
                  error={customError}
                >
                  <NumberInput
                    ref={customRef}
                    value={customText}
                    maxLength={6}
                    placeholder="For example 50"
                    onChange={(event) => handleCustomChange(event.target.value)}
                    onBlur={() => saveDetails()}
                  />
                </Field>
              </>
            )}
          </Card>

          <Card as="section" lift={false} aria-labelledby="timer-details-heading" className="flex flex-col gap-3">
            <h2 id="timer-details-heading" className="text-sm font-medium text-ink-muted">
              What are you studying?
            </h2>
            <Field label="Subject" requirement="optional" hint="Filled into the entry form when you log the session.">
              <TextInput
                value={subject}
                maxLength={MAX_SUBJECT_LENGTH}
                list={listId}
                autoComplete="off"
                placeholder="For example Mathematics"
                onChange={(event) => setSubject(event.target.value)}
                onBlur={() => saveDetails()}
              />
            </Field>
            <datalist id={listId}>
              {subjectSuggestions(state.sessions).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <Field label="Topic" requirement="optional">
              <TextInput
                value={topic}
                maxLength={MAX_TOPIC_LENGTH}
                autoComplete="off"
                placeholder="For example Quadratic equations"
                onChange={(event) => setTopic(event.target.value)}
                onBlur={() => saveDetails()}
              />
            </Field>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmingReset}
        onOpenChange={setConfirmingReset}
        title="Reset the timer?"
        description={`The ${describeElapsed(elapsed)} you timed is not saved anywhere yet. Resetting discards it. Choose Keep timer, then Stop and review or Log this session, to keep it.`}
        confirmLabel="Reset and discard"
        cancelLabel="Keep timer"
        onConfirm={doReset}
      />
    </div>
  );
}
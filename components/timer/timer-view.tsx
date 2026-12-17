"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useEntryDialog } from "@/components/entry/entry-dialog";
import { useStudy } from "@/components/providers/study-provider";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { NumberInput, TextInput } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { MAX_SUBJECT_LENGTH, MAX_TOPIC_LENGTH } from "@/lib/schemas";
import { subjectSuggestions } from "@/lib/selectors";
import {
  MAX_TIMER_MINUTES,
  MIN_TIMER_MINUTES,
  PRESETS,
  canLogSession,
  createTimer,
  elapsedMs,
  formatClock,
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

type LastAction = "started" | "paused" | "resumed" | "reset";

const ACTION_TEXT: Record<LastAction, string> = {
  started: "Timer started.",
  paused: "Timer paused.",
  resumed: "Timer resumed.",
  reset: "Timer reset.",
};

/** "12 min 3 s", "25 min", "42 s". Whole seconds, rounded down. */
function describeElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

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
      <div className="flex max-w-2xl flex-col gap-3">
        <Skeleton className="h-10" />
        <Skeleton className="h-48" />
        <Skeleton className="h-32" />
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
  const preferences = state.focusTimer;
  const clock = useCallback(() => now().getTime(), [now]);

  // This panel only exists after saved data has loaded, so reading the tab's storage here is safe.
  const [timer, setTimer] = useState<TimerState>(
    () => readStoredTimer() ?? createTimer(preferences.presetMinutes),
  );
  const [nowMs, setNowMs] = useState(clock);
  const [customText, setCustomText] = useState(() => {
    const minutes = Math.round(timer.targetMs / MS_PER_MINUTE);
    return PRESETS.includes(minutes) ? "" : String(minutes);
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

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="text-base text-ink-muted">
        The timer measures real time that has passed, even if this tab is in the background. It never saves anything
        by itself: when you finish you choose whether to log the session.
      </p>

      <section
        aria-labelledby="timer-heading"
        className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="timer-heading" className="font-serif text-lg font-semibold text-ink">
            Session timer
          </h2>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>

        {setupLocked ? (
          <p className="text-sm text-ink-muted">
            Length: <span className="tnum font-medium text-ink">{targetMinutes} min</span>
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div role="group" aria-labelledby="timer-length-label" className="flex flex-col gap-2">
              <span id="timer-length-label" className="text-sm font-medium text-ink">
                Length
              </span>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((minutes) => {
                  const selected = customText.trim() === "" && targetMinutes === minutes;
                  return (
                    <Button
                      key={minutes}
                      variant={selected ? "primary" : "secondary"}
                      aria-pressed={selected}
                      onClick={() => handlePreset(minutes)}
                      className="tnum"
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
              className="max-w-xs"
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
          </div>
        )}

        <div className="grid grid-cols-[1fr_auto] items-end gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="text-sm text-ink-muted">
              Time left
            </p>
            <p className="tnum text-display font-semibold text-ink">
              {formatClock(Math.ceil(remaining / 1000))}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-ink-muted">
              Elapsed
            </p>
            <p className="tnum text-xl font-medium text-ink">
              {formatClock(Math.floor(elapsed / 1000))}
            </p>
          </div>
        </div>

        <ProgressBar
          label="Progress"
          value={elapsed}
          max={timer.targetMs}
          valueText={`${formatClock(Math.floor(elapsed / 1000))} of ${formatClock(Math.round(timer.targetMs / 1000))}`}
          tone={completed ? "success" : "accent"}
        />

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={primaryAction}>
            {primaryLabel}
          </Button>
          {phase === "running" || phase === "paused" ? (
            <Button size="lg" variant="secondary" onClick={handleStop}>
              Stop and review
            </Button>
          ) : null}
          {phase === "running" || phase === "paused" || (phase === "finished" && loggable) ? (
            <Button size="lg" variant="secondary" onClick={handleReset}>
              Reset
            </Button>
          ) : null}
        </div>

        <VisuallyHidden role="status" aria-live="polite">
          {announcement}
        </VisuallyHidden>
      </section>

      {phase === "finished" ? (
        <section
          aria-labelledby="timer-summary-heading"
          className="flex flex-col gap-2 rounded-lg border border-line bg-surface-muted p-4 sm:p-6"
        >
          <h2 id="timer-summary-heading" className="font-serif text-lg font-semibold text-ink">
            Session summary
          </h2>
          <p className="text-base text-ink">
            {completed
              ? `Time is up. You focused for ${describeElapsed(elapsed)}.`
              : `You stopped early. You focused for ${describeElapsed(elapsed)} of ${targetMinutes} min.`}
          </p>
          {loggable ? (
            <p className="text-sm text-ink-muted">
              {handedOff
                ? "The entry form opened with these details. The session is saved only if you press Save entry there. The timer stays here until you reset it."
                : `Log this session opens the entry form with ${minutesForLog(elapsed)} min filled in. You review it, add your confidence and save it yourself.`}
            </p>
          ) : (
            <p className="text-sm text-ink-muted">
              Less than a minute was timed, so there is nothing to log. Reset the timer when you are ready to start
              again.
            </p>
          )}
        </section>
      ) : null}

      <section
        aria-labelledby="timer-details-heading"
        className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4 sm:p-6"
      >
        <h2 id="timer-details-heading" className="font-serif text-lg font-semibold text-ink">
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
      </section>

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

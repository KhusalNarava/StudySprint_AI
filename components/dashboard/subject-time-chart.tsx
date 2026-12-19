"use client";

import { motion } from "framer-motion";
import { BarChart3, CalendarDays, PieChart } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { ChartFrame } from "@/components/system/chart-frame";
import { FloatingPanel } from "@/components/system/floating";
import { ICON_STROKE } from "@/components/system/icons";
import { GrowBar, usePrefersReducedMotion } from "@/components/system/motion";
import { DURATION_SLOW, EASE_OUT, STAGGER } from "@/components/system/motion-tokens";
import { SectionCard } from "@/components/system/section-card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  dailyMinutesLast7,
  lastSevenDaysWindow,
  loadChartMode,
  saveChartMode,
  subjectShares,
  type ChartMode,
  type DailyPoint,
  type SubjectShare,
} from "@/lib/chart-data";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { StudySession } from "@/lib/types";

const INFO =
  "Adds up the minutes of every session from today and the 6 days before. The share is each subject's part of that total. Bars and Donut group the time by subject; Daily shows each day as a column split by subject.";

// The stored mode value stays "trend" so a saved choice still loads; the student sees "Daily".
const MODE_OPTIONS = [
  { value: "bars", label: "Bars", icon: <BarChart3 aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
  { value: "donut", label: "Donut", icon: <PieChart aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
  { value: "trend", label: "Daily", icon: <CalendarDays aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
] as const;

/** The one-line conclusion above the plot. */
export function chartHeadline(mode: ChartMode, shares: readonly SubjectShare[], days: readonly DailyPoint[]): string {
  if (mode === "trend") {
    const best = days.reduce((top, day) => (day.minutes > top.minutes ? day : top), days[0]);
    const total = days.reduce((sum, day) => sum + day.minutes, 0);
    return best && best.minutes > 0
      ? `${minutesToHoursLabel(total)} in 7 days. ${best.label} was your longest day, at ${minutesToHoursLabel(best.minutes)}.`
      : "No study time in the last 7 days yet.";
  }
  const top = shares[0];
  if (!top) return "No study time in the last 7 days yet.";
  return shares.length === 1
    ? `All of your study time this week went to ${top.subject}.`
    : `${top.subject} took ${top.percent}% of your study time this week.`;
}

/** Which item shows its tooltip. Hover, focus and tap set it; Escape or a tap outside clears it. */
function useActive(): {
  active: string | null;
  setActive: (key: string | null) => void;
  rootRef: RefObject<HTMLDivElement | null>;
} {
  const [active, setActive] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active === null) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setActive(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [active]);
  return { active, setActive, rootRef };
}

// Tooltips are portalled and clamped inside the viewport (FloatingPanel), so no card edge clips them.
const TIP_CLASS =
  "pointer-events-none z-(--z-popover) block w-max max-w-[min(16rem,calc(100vw-1rem))] animate-fade-in rounded-md border border-line-hover bg-surface-overlay px-2.5 py-1.5 text-xs text-ink shadow-overlay";

const shareText = (row: SubjectShare) => `${minutesToHoursLabel(row.minutes)}, ${row.percent}% of your time`;

/** The share, set apart from the duration as a small muted pill. */
function SharePill({ percent }: { percent: number }) {
  return <span className="tnum ml-1.5 rounded-full bg-surface-3 px-1.5 py-0.5 text-xs font-normal text-ink-subtle">{percent}%</span>;
}

function BarsChart({ rows }: { rows: readonly SubjectShare[] }) {
  const { active, setActive, rootRef } = useActive();
  const max = Math.max(1, ...rows.map((row) => row.minutes));
  return (
    <div ref={rootRef}>
      <ul className="flex flex-col gap-1">
        {rows.map((row, index) => (
          <BarRow key={row.subjectKey} row={row} index={index} max={max} active={active === row.subjectKey} setActive={setActive} />
        ))}
      </ul>
    </div>
  );
}

function BarRow({
  row,
  index,
  max,
  active,
  setActive,
}: {
  row: SubjectShare;
  index: number;
  max: number;
  active: boolean;
  setActive: (key: string | null) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
          <li className="relative">
            <button
              ref={ref}
              type="button"
              aria-describedby={active ? `tip-${row.subjectKey}` : undefined}
              onPointerEnter={(event) => event.pointerType === "mouse" && setActive(row.subjectKey)}
              onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
              onFocus={() => setActive(row.subjectKey)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(row.subjectKey)}
              className="grid min-h-11 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-md px-1 py-1.5 text-left transition-[opacity] duration-fast ease-out hover:bg-surface-3"
            >
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink">
                <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                <span className="min-w-0 truncate">{row.subject}</span>
              </span>
              <span className="tnum text-sm font-medium text-ink-muted">
                {minutesToHoursLabel(row.minutes)}
                <SharePill percent={row.percent} />
              </span>
              <span className="col-span-2">
                <GrowBar value={row.minutes / max} tone="subject" color={row.color} index={index} className="h-2" />
              </span>
            </button>
            {active ? (
              <FloatingPanel anchorRef={ref} align="end" side="above" role="tooltip" className={TIP_CLASS}>
                <span id={`tip-${row.subjectKey}`}>
                  {row.subject}: {shareText(row)}
                </span>
              </FloatingPanel>
            ) : null}
          </li>
  );
}

function DonutChart({ rows, total }: { rows: readonly SubjectShare[]; total: number }) {
  const { active, setActive, rootRef } = useActive();
  const reduced = usePrefersReducedMotion();
  const current = rows.find((row) => row.subjectKey === active);
  // Where each segment starts on the 100-unit circle: the sum of the shares before it.
  const starts = rows.map((_, index) => rows.slice(0, index).reduce((sum, row) => sum + (row.minutes / total) * 100, 0));
  return (
    <div ref={rootRef} className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <div className="relative size-44 shrink-0">
        <svg aria-hidden viewBox="0 0 40 40" className="size-full -rotate-90">
          <circle cx="20" cy="20" r="16" fill="none" strokeWidth="6" className="stroke-surface-4" />
          {rows.map((row, index) => {
            const length = (row.minutes / total) * 100;
            const start = starts[index] ?? 0;
            return (
              <motion.circle
                key={row.subjectKey}
                cx="20"
                cy="20"
                r="16"
                fill="none"
                strokeWidth="6"
                pathLength={100}
                stroke={row.color}
                strokeDashoffset={-start}
                initial={reduced ? false : { strokeDasharray: "0 100" }}
                animate={{ strokeDasharray: `${length} ${100 - length}`, opacity: active && active !== row.subjectKey ? 0.35 : 1 }}
                transition={{ duration: DURATION_SLOW, ease: EASE_OUT, delay: reduced ? 0 : index * STAGGER * 2 }}
                onPointerEnter={(event) => event.pointerType === "mouse" && setActive(row.subjectKey)}
                onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
                onClick={() => setActive(row.subjectKey)}
              />
            );
          })}
        </svg>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
        >
          <span className="tnum max-w-full truncate text-xl font-semibold text-ink">
            {minutesToHoursLabel(current ? current.minutes : total)}
          </span>
          <span className="max-w-full truncate text-xs text-ink-subtle">
            {current ? `${current.subject}, ${current.percent}%` : "Total, 7 days"}
          </span>
        </div>
      </div>
      <ul className="flex min-w-0 flex-1 basis-44 flex-col gap-0.5">
        {rows.map((row) => (
          <li key={row.subjectKey}>
            <button
              type="button"
              aria-pressed={active === row.subjectKey}
              onPointerEnter={(event) => event.pointerType === "mouse" && setActive(row.subjectKey)}
              onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
              onFocus={() => setActive(row.subjectKey)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(row.subjectKey)}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-sm transition-[opacity] duration-fast ease-out hover:bg-surface-3"
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
              <span className="min-w-0 flex-1 truncate text-ink">{row.subject}</span>
              <span className="tnum text-ink-muted">
                {minutesToHoursLabel(row.minutes)} <span className="text-ink-subtle">{row.percent}%</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A round top for the Y axis and 4 even steps: 0, 30, 60 ... minutes, or whole hours past 2 h. */
export function dailyAxis(maxMinutes: number): { top: number; ticks: number[] } {
  const step = maxMinutes <= 60 ? 15 : maxMinutes <= 120 ? 30 : Math.ceil(maxMinutes / 4 / 60) * 60;
  const top = Math.max(step, Math.ceil(maxMinutes / step) * step);
  const ticks: number[] = [];
  for (let value = 0; value <= top; value += step) ticks.push(value);
  return { top, ticks };
}

function DailyColumn({
  day,
  rows,
  top,
  active,
  setActive,
}: {
  day: DailyPoint;
  rows: readonly SubjectShare[];
  top: number;
  active: boolean;
  setActive: (key: string | null) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const parts = rows.filter((row) => (day.bySubject[row.subjectKey] ?? 0) > 0);
  const detail = parts.map((row) => `${row.subject} ${minutesToHoursLabel(day.bySubject[row.subjectKey] ?? 0)}`).join(", ");
  return (
    <li className="flex h-full min-w-0 flex-col items-center justify-end">
      <button
        ref={ref}
        type="button"
        aria-label={`${day.label}: ${minutesToHoursLabel(day.minutes)}${detail ? `. ${detail}` : ""}`}
        aria-describedby={active ? `tip-${day.date}` : undefined}
        onPointerEnter={(event) => event.pointerType === "mouse" && setActive(day.date)}
        onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
        onFocus={() => setActive(day.date)}
        onBlur={() => setActive(null)}
        onClick={() => setActive(day.date)}
        className="flex h-full w-full min-w-6 max-w-12 flex-col-reverse items-stretch rounded-t-sm"
      >
        {parts.map((row) => (
          <span
            key={row.subjectKey}
            className="block w-full animate-fade-in first:rounded-b-none last:rounded-t-sm"
            style={{ height: `${((day.bySubject[row.subjectKey] ?? 0) / top) * 100}%`, backgroundColor: row.color }}
          />
        ))}
      </button>
      {active ? (
        <FloatingPanel anchorRef={ref} align="center" side="above" role="tooltip" className={TIP_CLASS}>
          <span id={`tip-${day.date}`} className="flex flex-col gap-0.5">
            <span className="font-semibold">
              {day.label}: {minutesToHoursLabel(day.minutes)}
            </span>
            {parts.map((row) => (
              <span key={row.subjectKey} className="flex items-center gap-1.5 text-ink-muted">
                <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                {row.subject}: {minutesToHoursLabel(day.bySubject[row.subjectKey] ?? 0)}
              </span>
            ))}
          </span>
        </FloatingPanel>
      ) : null}
    </li>
  );
}

/** Stacked columns, one per day, one segment per subject in its own colour, on a labelled minutes axis. */
function DailyChart({ days, rows }: { days: readonly DailyPoint[]; rows: readonly SubjectShare[] }) {
  const { active, setActive, rootRef } = useActive();
  const { top, ticks } = dailyAxis(Math.max(0, ...days.map((day) => day.minutes)));
  return (
    <div ref={rootRef} className="flex flex-col gap-2">
      <div className="flex h-44 gap-2">
        <div aria-hidden className="flex w-4 shrink-0 items-center justify-center">
          <span className="-rotate-180 text-xs text-ink-subtle [writing-mode:vertical-rl]">Minutes</span>
        </div>
        <div aria-hidden className="tnum relative w-8 shrink-0 text-right text-xs text-ink-subtle">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>
              {tick}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 border-b border-line">
          {ticks.slice(1).map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 border-t border-dashed border-line"
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          <ul className="relative grid h-full grid-cols-7 justify-items-center gap-1">
            {days.map((day) => (
              <DailyColumn key={day.date} day={day} rows={rows} top={top} active={active === day.date} setActive={setActive} />
            ))}
          </ul>
        </div>
      </div>
      <ul aria-hidden className="ml-16 grid grid-cols-7 gap-1 text-center text-xs text-ink-subtle">
        {days.map((day) => (
          <li key={day.date}>{day.label}</li>
        ))}
      </ul>
    </div>
  );
}

/** The screen-reader version of every mode: two real tables, always in the page. */
function DataTables({ rows, days }: { rows: readonly SubjectShare[]; days: readonly DailyPoint[] }) {
  const id = useId();
  return (
    <div className="sr-only">
      <table aria-describedby={`${id}-note`}>
        <caption>Study time per subject, last 7 days</caption>
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col">Time studied</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.subjectKey}>
              <th scope="row">{row.subject}</th>
              <td>{minutesToHoursLabel(row.minutes)}</td>
              <td>{row.percent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p id={`${id}-note`}>The same numbers as the chart.</p>
      <table>
        <caption>Study time per day, last 7 days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Time studied</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <th scope="row">{day.label}</th>
              <td>{minutesToHoursLabel(day.minutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Study time for the last 7 days with a Bars | Donut | Daily switch. The choice is remembered. */
export function StudyTimeCard({ sessions, today }: { sessions: readonly StudySession[]; today: string }) {
  // The card only mounts after saved data has loaded, so reading storage here cannot mismatch the server HTML.
  const [mode, setMode] = useState<ChartMode>(() => loadChartMode());
  const rows = useMemo(() => subjectShares(sessions, lastSevenDaysWindow(today)), [sessions, today]);
  const days = useMemo(() => dailyMinutesLast7(sessions, today), [sessions, today]);
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);

  function choose(next: ChartMode) {
    setMode(next);
    saveChartMode(next);
  }

  return (
    <SectionCard
      title="Study time per subject"
      info={INFO}
      infoLabel="How study time is calculated"
      lift={false}
      controls={
        total > 0 ? (
          <SegmentedControl aria-label="Chart type" options={MODE_OPTIONS} value={mode} onValueChange={choose} />
        ) : undefined
      }
    >
      {total > 0 ? (
        <>
          <ChartFrame headline={chartHeadline(mode, rows, days)}>
            {/* Keyed by mode so each chart plays its entrance when it is picked. */}
            <div key={mode} className="animate-fade-in">
              {mode === "bars" ? <BarsChart rows={rows} /> : null}
              {mode === "donut" ? <DonutChart rows={rows} total={total} /> : null}
              {mode === "trend" ? <DailyChart days={days} rows={rows} /> : null}
            </div>
          </ChartFrame>
          <DataTables rows={rows} days={days} />
        </>
      ) : (
        <p className="text-sm text-ink-subtle">No study time in the last 7 days yet. Add a new session to see it here.</p>
      )}
    </SectionCard>
  );
}

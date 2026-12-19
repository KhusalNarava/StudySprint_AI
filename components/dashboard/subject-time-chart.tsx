"use client";

import { motion } from "framer-motion";
import { BarChart3, LineChart, PieChart } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ChartFrame } from "@/components/system/chart-frame";
import { ICON_STROKE } from "@/components/system/icons";
import { GrowBar, usePrefersReducedMotion } from "@/components/system/motion";
import { DURATION_COUNT, DURATION_SLOW, EASE_OUT, STAGGER } from "@/components/system/motion-tokens";
import { SectionCard } from "@/components/system/section-card";
import { cn } from "@/components/ui/cn";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  dailyMinutesLast7,
  lastSevenDaysWindow,
  loadChartMode,
  saveChartMode,
  sparklinePoints,
  subjectShares,
  type ChartMode,
  type DailyPoint,
  type SubjectShare,
} from "@/lib/chart-data";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { StudySession } from "@/lib/types";

const INFO =
  "Adds up the minutes of every session from today and the 6 days before. The share is each subject's part of that total. Bars and Donut group the time by subject; Trend shows the total for each day.";

const MODE_OPTIONS = [
  { value: "bars", label: "Bars", icon: <BarChart3 aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
  { value: "donut", label: "Donut", icon: <PieChart aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
  { value: "trend", label: "Trend", icon: <LineChart aria-hidden className="size-4" strokeWidth={ICON_STROKE} /> },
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

function Tip({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <span
      role="tooltip"
      style={style}
      className={cn(
        "pointer-events-none absolute z-(--z-popover) w-max max-w-[min(16rem,calc(100vw-3rem))] animate-fade-in rounded-md border border-line-hover bg-surface-overlay px-2.5 py-1.5 text-xs text-ink shadow-overlay",
        className,
      )}
    >
      {children}
    </span>
  );
}

const shareText = (row: SubjectShare) => `${minutesToHoursLabel(row.minutes)}, ${row.percent}% of your time`;

function BarsChart({ rows }: { rows: readonly SubjectShare[] }) {
  const { active, setActive, rootRef } = useActive();
  const max = Math.max(1, ...rows.map((row) => row.minutes));
  return (
    <div ref={rootRef}>
      <ul className="flex flex-col gap-1">
        {rows.map((row, index) => (
          <li key={row.subjectKey} className="relative">
            <button
              type="button"
              aria-describedby={active === row.subjectKey ? `tip-${row.subjectKey}` : undefined}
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
                {minutesToHoursLabel(row.minutes)} <span className="text-ink-subtle">{row.percent}%</span>
              </span>
              <span className="col-span-2">
                <GrowBar value={row.minutes / max} tone="subject" color={row.color} index={index} className="h-2" />
              </span>
            </button>
            {active === row.subjectKey ? (
              <Tip className="right-1 bottom-full -mb-1">
                <span id={`tip-${row.subjectKey}`}>
                  {row.subject}: {shareText(row)}
                </span>
              </Tip>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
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

function TrendChart({ days, total }: { days: readonly DailyPoint[]; total: number }) {
  const { active, setActive, rootRef } = useActive();
  const reduced = usePrefersReducedMotion();
  // The library gives the points of a 0..100 box (y = 100 at 0 minutes, 0 at the busiest day).
  const spark = useMemo(
    () =>
      sparklinePoints(
        days.map((day) => day.minutes),
        100,
        100,
      ),
    [days],
  );
  const coords = spark.points
    .split(" ")
    .filter(Boolean)
    .map((pair) => pair.split(",").map(Number) as [number, number]);
  const currentDay = days.find((day) => day.date === active);
  return (
    <div ref={rootRef}>
      <div className="relative h-40 px-5 pb-1 pt-5">
        <div className="relative size-full border-b border-line">
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <motion.polyline
              points={spark.points}
              fill="none"
              stroke="var(--accent-solid)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: DURATION_COUNT, ease: EASE_OUT }}
            />
          </svg>
          {coords.map(([x, y], index) => {
            const day = days[index];
            if (!day) return null;
            return (
              <button
                key={day.date}
                type="button"
                aria-label={`${day.label}: ${minutesToHoursLabel(day.minutes)}`}
                aria-describedby={active === day.date ? `tip-${day.date}` : undefined}
                onPointerEnter={(event) => event.pointerType === "mouse" && setActive(day.date)}
                onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
                onFocus={() => setActive(day.date)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(day.date)}
                style={{ left: `${x}%`, top: `${y}%` }}
                className="group absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center pointer-coarse:size-11"
              >
                <span
                  className={cn(
                    "size-2.5 rounded-full border-2 border-accent-solid bg-canvas transition-[transform] duration-fast ease-out group-hover:scale-125",
                    active === day.date && "scale-125",
                  )}
                />
              </button>
            );
          })}
          {currentDay ? (
            <Tip
              className="-translate-x-1/2 -translate-y-full"
              style={{ left: `${coords[days.indexOf(currentDay)]?.[0] ?? 0}%`, top: `calc(${coords[days.indexOf(currentDay)]?.[1] ?? 0}% - 0.75rem)` }}
            >
              <span id={`tip-${currentDay.date}`}>
                {currentDay.label}: {minutesToHoursLabel(currentDay.minutes)}
                {total > 0 ? `, ${Math.round((currentDay.minutes / total) * 100)}% of the week` : ""}
              </span>
            </Tip>
          ) : null}
        </div>
      </div>
      <ul aria-hidden className="grid grid-cols-7 px-5 text-center text-xs text-ink-subtle">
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

/** Study time for the last 7 days with a Bars | Donut | Trend switch. The choice is remembered. */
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
              {mode === "trend" ? <TrendChart days={days} total={total} /> : null}
            </div>
          </ChartFrame>
          <DataTables rows={rows} days={days} />
        </>
      ) : (
        <p className="text-sm text-ink-subtle">No study time in the last 7 days yet. Log a session to see it here.</p>
      )}
    </SectionCard>
  );
}

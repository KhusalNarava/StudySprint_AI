import { ArrowDownRight, ArrowRight, ArrowUpRight, TrendingUp, type LucideIcon } from "lucide-react";
import { SectionCard } from "@/components/system/section-card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  formatAverage,
  TRAJECTORY_GROUP_SIZE,
  type ConfidenceTrajectory,
  type TrajectoryDirection,
} from "@/lib/analytics";
import { subjectColorVar, type SubjectColorMap } from "@/lib/subject-color";
import { DIRECTION_LABEL, formatDelta, joinNames } from "./format";
import { historyHref } from "./history-link";

const DIRECTION_ICON: Record<TrajectoryDirection, LucideIcon> = {
  improving: ArrowUpRight,
  flat: ArrowRight,
  declining: ArrowDownRight,
};

type ReadyTrajectory = Extract<ConfidenceTrajectory, { status: "ready" }>;

export interface TrajectorySectionProps {
  trajectories: readonly ConfidenceTrajectory[];
  windowSentence: string;
  /** Colours for the subjects on screen (see subjectColorMap). */
  colors?: SubjectColorMap;
}

/** One line saying what the trend shows. Only subjects with a ready trend are named. */
function trendHeadline(ready: readonly ReadyTrajectory[]): string {
  if (ready.length === 0) return "Still building a baseline. Keep logging to see a trend.";
  const names = (direction: TrajectoryDirection) =>
    ready.filter((item) => item.direction === direction).map((item) => item.subject);
  const up = names("improving");
  const down = names("declining");
  const parts: string[] = [];
  if (up.length > 0) parts.push(`Confidence is rising in ${joinNames(up)}.`);
  if (down.length > 0) parts.push(`It is falling in ${joinNames(down)}.`);
  return parts.length > 0 ? parts.join(" ") : "Your confidence is steady across your subjects.";
}

/**
 * Confidence trend per subject. A subject with a single session is not listed (D5).
 * Two to five sessions show "Building baseline". Neutral styling: the subject's own colour for every
 * direction, no red or green.
 */
export function TrajectorySection({ trajectories, windowSentence, colors }: TrajectorySectionProps) {
  const listed = trajectories.filter((item) => item.sessionsHave >= 2);
  const ready = listed.filter((item): item is ReadyTrajectory => item.status === "ready");

  return (
    <SectionCard
      title="Confidence trend"
      headline={listed.length === 0 ? "No trend to show yet." : trendHeadline(ready)}
      infoLabel="How the confidence trend is worked out"
      info={
        <>
          How your confidence in a subject is moving: your latest {TRAJECTORY_GROUP_SIZE} sessions compared with the{" "}
          {TRAJECTORY_GROUP_SIZE} before them. {windowSentence}. Confidence is the verified rating when one exists,
          otherwise the rating you gave yourself.
        </>
      }
      footer={
        listed.length > 0 ? (
          <a href={historyHref()} className={buttonClasses("ghost", "sm", "-ml-2.5")}>
            See sessions in History
            <ArrowRight aria-hidden className="size-4" />
          </a>
        ) : undefined
      }
      lift={false}
      className="h-full"
    >
      {listed.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          headingLevel={3}
          title="No trend yet"
          description="No subject has two or more sessions in this window yet, so there is no trend to show. A trend starts to build once a subject has been studied more than once."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {listed.map((item) => (
            <li key={item.subjectKey} className="flex min-w-0 flex-col gap-2.5 py-3 first:pt-0 last:pb-0">
              {item.status === "building_baseline" ? <BaselineRow item={item} colors={colors} /> : <TrajectoryReady item={item} colors={colors} />}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function SubjectName({ subject, colors }: { subject: string; colors?: SubjectColorMap }) {
  return (
    <p className="flex min-w-0 items-center gap-2 break-words font-semibold text-ink">
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: subjectColorVar(subject, colors) }} />
      {subject}
    </p>
  );
}

/** Position on the 1 to 5 confidence scale, as a percentage of the track. */
function scalePercent(average: number): number {
  return Math.min(100, Math.max(0, ((average - 1) / 4) * 100));
}

function BaselineRow({ item, colors }: { item: Extract<ConfidenceTrajectory, { status: "building_baseline" }>; colors?: SubjectColorMap }) {
  const needed = Math.max(item.sessionsNeeded, 1);
  const color = subjectColorVar(item.subject, colors);
  return (
    <>
      <SubjectName subject={item.subject} colors={colors} />
      {/* One small step per session still needed. Decorative: the sentence below says it in words. */}
      <div aria-hidden className="flex max-w-48 gap-1">
        {Array.from({ length: needed }, (_, step) => (
          <span
            key={step}
            className="h-1.5 flex-1 rounded-full bg-surface-4"
            style={step < item.sessionsHave ? { backgroundColor: color } : undefined}
          />
        ))}
      </div>
      <p className="tnum text-sm text-ink-muted">
        Building baseline: {item.sessionsHave} of {item.sessionsNeeded} sessions
      </p>
    </>
  );
}

function TrajectoryReady({ item, colors }: { item: ReadyTrajectory; colors?: SubjectColorMap }) {
  const Icon = DIRECTION_ICON[item.direction];
  const before = scalePercent(item.previousAverage);
  const now = scalePercent(item.recentAverage);
  const color = subjectColorVar(item.subject, colors);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <SubjectName subject={item.subject} colors={colors} />
        <Badge variant="info" className="gap-1.5 text-sm">
          <Icon aria-hidden className="size-4" />
          {DIRECTION_LABEL[item.direction]}
        </Badge>
      </div>
      {/* Before and now on the 1 to 5 scale. Hollow ring is before, filled dot is now, so colour is not the only cue. */}
      <div aria-hidden className="flex flex-col gap-1.5 px-2">
        <div className="relative h-1.5 rounded-full bg-surface-4">
          <span
            className="absolute inset-y-0 origin-left animate-grow-x rounded-full opacity-40"
            style={{ left: `${Math.min(before, now)}%`, width: `${Math.abs(now - before)}%`, backgroundColor: color }}
          />
          <span
            className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 animate-fade-in rounded-full border-2 bg-surface"
            style={{ left: `${before}%`, borderColor: color }}
          />
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 animate-scale-in rounded-full border-2 border-surface"
            style={{ left: `${now}%`, backgroundColor: color }}
          />
        </div>
        <div className="tnum flex items-center justify-between text-xs text-ink-subtle">
          <span>1</span>
          <span>Ring: before. Dot: now.</span>
          <span>5</span>
        </div>
      </div>
      <p className="tnum text-sm text-ink">
        Average confidence {formatAverage(item.previousAverage)} before, {formatAverage(item.recentAverage)} now (
        {formatDelta(item.delta)}, out of 5)
      </p>
    </>
  );
}

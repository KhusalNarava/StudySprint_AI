import { ArrowDownRight, ArrowRight, ArrowUpRight, TrendingUp, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  formatAverage,
  TRAJECTORY_GROUP_SIZE,
  type ConfidenceTrajectory,
  type TrajectoryDirection,
} from "@/lib/analytics";
import { DIRECTION_LABEL, formatDelta } from "./format";
import { HowItWorks } from "./how-it-works";
import { SectionEmpty, SectionHeader } from "./section-parts";

const DIRECTION_ICON: Record<TrajectoryDirection, LucideIcon> = {
  improving: ArrowUpRight,
  flat: ArrowRight,
  declining: ArrowDownRight,
};

export interface TrajectorySectionProps {
  trajectories: readonly ConfidenceTrajectory[];
  windowSentence: string;
}

/**
 * Confidence trend per subject. A subject with a single session is not listed (D5).
 * Two to five sessions show "Building baseline". Neutral styling: one chart colour for every
 * direction, no red or green.
 */
export function TrajectorySection({ trajectories, windowSentence }: TrajectorySectionProps) {
  const headingId = useId();
  const listed = trajectories.filter((item) => item.sessionsHave >= 2);

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <SectionHeader headingId={headingId} title="Confidence trajectory" summary="Latest sessions against the ones before.">
        <HowItWorks>
          <p>
            How your confidence in a subject is moving: your latest {TRAJECTORY_GROUP_SIZE} sessions compared with the{" "}
            {TRAJECTORY_GROUP_SIZE} before them. {windowSentence}. Confidence is the verified rating when one exists,
            otherwise the rating you gave yourself.
          </p>
        </HowItWorks>
      </SectionHeader>

      {listed.length === 0 ? (
        <SectionEmpty icon={TrendingUp}>
          <p>
            No subject has two or more sessions in this window yet, so there is no trend to show. A trajectory starts to
            build once a subject has been studied more than once.
          </p>
        </SectionEmpty>
      ) : (
        <Card padding="none">
          <ul className="flex flex-col divide-y divide-line">
            {listed.map((item) => (
              <li
                key={item.subjectKey}
                className="flex min-w-0 flex-col gap-3 p-4 transition-colors duration-fast ease-out hover:bg-surface-2 sm:px-6"
              >
                {item.status === "building_baseline" ? <BaselineRow item={item} /> : <TrajectoryReady item={item} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

/** Position on the 1 to 5 confidence scale, as a percentage of the track. */
function scalePercent(average: number): number {
  return Math.min(100, Math.max(0, ((average - 1) / 4) * 100));
}

function BaselineRow({ item }: { item: Extract<ConfidenceTrajectory, { status: "building_baseline" }> }) {
  const needed = Math.max(item.sessionsNeeded, 1);
  return (
    <>
      <p className="break-words font-semibold text-ink">{item.subject}</p>
      {/* One small step per session still needed. Decorative: the sentence below says it in words. */}
      <div aria-hidden className="flex max-w-48 gap-1">
        {Array.from({ length: needed }, (_, step) => (
          <span key={step} className={`h-1.5 flex-1 rounded-full ${step < item.sessionsHave ? "bg-chart-1" : "bg-surface-4"}`} />
        ))}
      </div>
      <p className="tnum text-sm text-ink-muted">
        Building baseline: {item.sessionsHave} of {item.sessionsNeeded} sessions
      </p>
    </>
  );
}

function TrajectoryReady({ item }: { item: Extract<ConfidenceTrajectory, { status: "ready" }> }) {
  const Icon = DIRECTION_ICON[item.direction];
  const before = scalePercent(item.previousAverage);
  const now = scalePercent(item.recentAverage);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="min-w-0 break-words font-semibold text-ink">{item.subject}</p>
        <Badge variant="info" className="gap-1.5 text-sm">
          <Icon aria-hidden className="size-4" />
          {DIRECTION_LABEL[item.direction]}
        </Badge>
      </div>
      {/* Before and now on the 1 to 5 scale. Hollow ring is before, filled dot is now, so colour is not the only cue. */}
      <div aria-hidden className="flex flex-col gap-1.5 px-2">
        <div className="relative h-1.5 rounded-full bg-surface-4">
          <span
            className="absolute inset-y-0 origin-left animate-grow-x rounded-full bg-chart-1/40"
            style={{ left: `${Math.min(before, now)}%`, width: `${Math.abs(now - before)}%` }}
          />
          <span
            className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 animate-fade-in rounded-full border-2 border-chart-1 bg-surface"
            style={{ left: `${before}%` }}
          />
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 animate-fade-in rounded-full border-2 border-surface bg-chart-1"
            style={{ left: `${now}%` }}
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

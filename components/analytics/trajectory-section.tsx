import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import {
  formatAverage,
  TRAJECTORY_GROUP_SIZE,
  type ConfidenceTrajectory,
  type TrajectoryDirection,
} from "@/lib/analytics";
import { DIRECTION_LABEL, formatDelta } from "./format";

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
 * Two to five sessions show "Building baseline". Neutral styling: no red or green.
 */
export function TrajectorySection({ trajectories, windowSentence }: TrajectorySectionProps) {
  const headingId = useId();
  const listed = trajectories.filter((item) => item.sessionsHave >= 2);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 border-t border-line pt-6">
      <div>
        <h2 id={headingId} className="font-serif text-xl font-semibold text-ink">
          Confidence trajectory
        </h2>
        <p className="mt-1 max-w-prose text-sm text-ink-muted">
          How your confidence in a subject is moving: your latest {TRAJECTORY_GROUP_SIZE} sessions compared with the{" "}
          {TRAJECTORY_GROUP_SIZE} before them. {windowSentence}. Confidence is the verified rating when one exists,
          otherwise the rating you gave yourself.
        </p>
      </div>

      {listed.length === 0 ? (
        <p className="max-w-prose rounded-lg border border-dashed border-line-strong px-4 py-6 text-sm text-ink-muted">
          No subject has two or more sessions in this window yet, so there is no trend to show. A trajectory starts to
          build once a subject has been studied more than once.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {listed.map((item) => (
            <li key={item.subjectKey} className="min-w-0 rounded-lg border border-line bg-surface p-4">
              <p className="break-words font-semibold text-ink">{item.subject}</p>
              {item.status === "building_baseline" ? (
                <p className="tnum mt-1 text-sm text-ink-muted">
                  Building baseline: {item.sessionsHave} of {item.sessionsNeeded} sessions
                </p>
              ) : (
                <TrajectoryReady item={item} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrajectoryReady({ item }: { item: Extract<ConfidenceTrajectory, { status: "ready" }> }) {
  const Icon = DIRECTION_ICON[item.direction];
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <Badge variant="info" className="gap-1.5 text-sm">
        <Icon aria-hidden className="size-4" />
        {DIRECTION_LABEL[item.direction]}
      </Badge>
      <span className="tnum text-ink">
        Average confidence {formatAverage(item.previousAverage)} before, {formatAverage(item.recentAverage)} now (
        {formatDelta(item.delta)}, out of 5)
      </span>
    </div>
  );
}

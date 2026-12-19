import { Info, Laptop, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ICON_STROKE } from "@/components/system/icons";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type { PlanResult, RebalanceResult } from "@/lib/ai/schemas";
import type { SubjectColorMap } from "@/lib/subject-color";
import type { CoachNotice } from "./use-coach-request";
import { PlanDays, planMinutes } from "./plan-days";

/** Every result says who wrote it. Local text is never presented as AI text. */
export function SourceBadge({ source }: { source: "ai" | "local" }) {
  return source === "ai" ? (
    <Badge variant="accent">
      <Sparkles aria-hidden className="size-3" strokeWidth={ICON_STROKE} />
      AI suggestion
    </Badge>
  ) : (
    <Badge variant="neutral">
      <Laptop aria-hidden className="size-3" strokeWidth={ICON_STROKE} />
      Local guidance (no AI key)
    </Badge>
  );
}

const NOTICE_TEXT: Record<Exclude<CoachNotice, null>, string> = {
  offline: "You are offline, so this guidance was made on your device from your own sessions.",
  error: "The coach could not be reached just now, so this guidance was made on your device from your own sessions.",
};

export function ResultNotice({ notice }: { notice: CoachNotice }) {
  if (!notice) return null;
  return (
    <p className="flex items-start gap-2 text-sm text-ink-muted" role="status">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-info" strokeWidth={ICON_STROKE} />
      <span>{NOTICE_TEXT[notice]}</span>
    </p>
  );
}

/** Calm placeholder while a request runs. The button that started it is disabled meanwhile. */
export function ResultSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <VisuallyHidden>{label}</VisuallyHidden>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
    </div>
  );
}

/** Summary, warnings and the day list of one plan, with its source badge on top. */
export function PlanBody({
  plan,
  source,
  notice = null,
  colors,
  children,
}: {
  plan: PlanResult | RebalanceResult;
  source: "ai" | "local";
  notice?: CoachNotice;
  colors?: SubjectColorMap;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SourceBadge source={source} />
        <span className="tnum text-xs text-ink-subtle">
          {planMinutes(plan.days)} min over {plan.days.length} {plan.days.length === 1 ? "day" : "days"}
        </span>
      </div>
      <ResultNotice notice={notice} />
      <p className="wrap-anywhere text-sm text-ink">{plan.summary}</p>
      {plan.warnings.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm text-ink-muted">
          {plan.warnings.map((warning) => (
            <li key={warning} className="wrap-anywhere">
              {warning}
            </li>
          ))}
        </ul>
      ) : null}
      <PlanDays days={plan.days} colors={colors} />
      {children}
    </div>
  );
}

"use client";

import { RefreshCw } from "lucide-react";
import { FadeUp } from "@/components/system/motion";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import type { PlanSectionProps } from "./plan-section";
import { toPlanBody } from "./plan-section";
import { PlanBody, ResultNotice, ResultSkeleton, SourceBadge } from "./result-parts";
import { useCoachRequest } from "./use-coach-request";

const INFO =
  "The coach looks at the minutes still missing from your weekly goal and spreads them over the days ahead, starting with the subjects you have left longest. Your saved plan stays as it is until you choose Use this plan.";

export type RebalanceSectionProps = Pick<PlanSectionProps, "buildDigest" | "saved" | "onUse" | "colors">;

/** "I fell behind": one tap builds a revised plan, shown beside the saved plan. Nothing is replaced silently. */
export function RebalanceSection({ buildDigest, saved, onUse, colors }: RebalanceSectionProps) {
  const { state, run, reset } = useCoachRequest("rebalance");
  const loading = state.status === "loading";
  const fresh = state.status === "done" && state.result.mode === "rebalance" ? state : null;

  return (
    <SectionCard
      title="I fell behind"
      headline="Spread the minutes you are missing over the days ahead."
      info={INFO}
      infoLabel="How a revised plan is made"
    >
      <div className="flex flex-col gap-5">
        <div>
          <Button variant="secondary" onClick={() => void run(buildDigest())} disabled={loading} aria-busy={loading}>
            <RefreshCw aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
            {loading ? "Revising your plan" : "Revise my plan"}
          </Button>
        </div>

        {loading ? <ResultSkeleton label="Revising your plan" /> : null}

        {fresh && fresh.result.mode === "rebalance" && fresh.result.days.length === 0 ? (
          <FadeUp key={fresh.result.summary} className="flex flex-col gap-3 border-t border-line pt-4">
            <SourceBadge source={fresh.result.source} />
            <ResultNotice notice={fresh.notice} />
            <p className="wrap-anywhere text-sm text-ink">{fresh.result.summary}</p>
          </FadeUp>
        ) : null}

        {fresh && fresh.result.mode === "rebalance" && fresh.result.days.length > 0 ? (
          <FadeUp key={fresh.result.summary} className="flex flex-col gap-4 border-t border-line pt-4">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-3">
                <h3 className="text-sm font-semibold text-ink">Your plan</h3>
                {saved ? (
                  <PlanBody plan={saved.plan} source={saved.source} colors={colors} />
                ) : (
                  <p className="text-sm text-ink-subtle">
                    You have no saved plan yet. The revised plan is shown on its own.
                  </p>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-3 border-t border-line pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                <h3 className="text-sm font-semibold text-ink">Revised plan</h3>
                <PlanBody plan={fresh.result} source={fresh.result.source} notice={fresh.notice} colors={colors} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  const body = toPlanBody(fresh.result);
                  if (body) onUse(body, fresh.result.source);
                  reset();
                }}
              >
                Use this plan
              </Button>
              <Button variant="secondary" onClick={reset}>
                Keep my plan
              </Button>
            </div>
          </FadeUp>
        ) : null}
      </div>
    </SectionCard>
  );
}

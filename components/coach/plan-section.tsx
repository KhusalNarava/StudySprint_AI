"use client";

import { CalendarDays, Trash2 } from "lucide-react";
import { FadeUp } from "@/components/system/motion";
import { ICON_STROKE } from "@/components/system/icons";
import { SectionCard } from "@/components/system/section-card";
import { Button } from "@/components/ui/button";
import type { CoachSuccess } from "@/lib/ai/schemas";
import { formatDisplayDate, formatLocalDate } from "@/lib/date";
import type { SubjectColorMap } from "@/lib/subject-color";
import type { ContextDigest } from "@/lib/types";
import { planMinutes } from "./plan-days";
import type { SavedPlan, SavedPlanBody } from "./plan-storage";
import { PlanBody, ResultSkeleton } from "./result-parts";
import { useCoachRequest } from "./use-coach-request";

const INFO =
  "The plan is built from a short summary of your own sessions: which subjects you have neglected, your weakest subject and the minutes left in your weekly goal. Nothing changes in your data until you choose Use this plan, and that only saves the plan on this device.";

export interface PlanSectionProps {
  buildDigest: () => ContextDigest;
  saved: SavedPlan | null;
  onUse: (plan: SavedPlanBody, source: "ai" | "local") => void;
  onClear: () => void;
  /** Colours for every subject the student studies, so a plan chip matches History and Analytics. */
  colors?: SubjectColorMap;
}

export function toPlanBody(result: CoachSuccess): SavedPlanBody | null {
  if (result.mode === "coach") return null;
  return { mode: result.mode, summary: result.summary, days: result.days, warnings: result.warnings } as SavedPlanBody;
}

/** "This week's plan": build a plan, keep it with Use this plan, remove it with Clear plan. */
export function PlanSection({ buildDigest, saved, onUse, onClear, colors }: PlanSectionProps) {
  const { state, run, reset } = useCoachRequest("plan");
  const loading = state.status === "loading";
  const fresh = state.status === "done" && state.result.mode === "plan" ? state : null;

  const headline = saved
    ? `Saved on ${formatDisplayDate(formatLocalDate(new Date(saved.savedAt)))}: ${planMinutes(saved.plan.days)} minutes over ${saved.plan.days.length} ${saved.plan.days.length === 1 ? "day" : "days"}.`
    : "Build a plan from your own sessions, then keep it or change it.";

  return (
    <SectionCard title="This week's plan" headline={headline} info={INFO} infoLabel="How the plan is built">
      <div className="flex flex-col gap-5">
        <div>
          <Button onClick={() => void run(buildDigest())} disabled={loading} aria-busy={loading}>
            <CalendarDays aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
            {loading ? "Building your plan" : "Build my plan"}
          </Button>
        </div>

        {loading ? <ResultSkeleton label="Building your plan" /> : null}

        {fresh && fresh.result.mode === "plan" ? (
          <FadeUp key={fresh.result.summary} className="flex flex-col gap-4 border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">New suggestion</h3>
            <PlanBody plan={fresh.result} source={fresh.result.source} notice={fresh.notice} colors={colors}>
              <div className="flex flex-wrap gap-2 pt-1">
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
                  Dismiss
                </Button>
              </div>
            </PlanBody>
          </FadeUp>
        ) : null}

        {saved ? (
          <div className="flex flex-col gap-4 border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">Your saved plan</h3>
            <PlanBody plan={saved.plan} source={saved.source} colors={colors}>
              <div className="pt-1">
                <Button variant="ghost" onClick={onClear}>
                  <Trash2 aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
                  Clear plan
                </Button>
              </div>
            </PlanBody>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

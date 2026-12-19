"use client";

import { FlaskConical, Plus, WifiOff } from "lucide-react";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useDataActions } from "@/components/history/data-controls";
import { useStudy } from "@/components/providers/study-provider";
import type { ViewProps } from "@/components/shell/views";
import { Stagger } from "@/components/system/motion";
import { DailyPace } from "@/components/system/daily-pace";
import { ICON_STROKE } from "@/components/system/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { NEW_SESSION_LABEL } from "@/lib/labels";
import { buildContextDigest } from "@/lib/context-digest";
import { loadDailyGoal } from "@/lib/consistency";
import { sessionSubjectColors } from "@/lib/subject-color";
import { AskSection } from "./ask-section";
import { DigestDisclosure } from "./digest-disclosure";
import { PlanSection } from "./plan-section";
import { planMinutes } from "./plan-days";
import { clearPlan, savePlan, useSavedPlan, type SavedPlanBody } from "./plan-storage";
import { RebalanceSection } from "./rebalance-section";

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => window.navigator.onLine, () => true);
}

function CoachSkeleton() {
  return (
    <div role="status">
      <VisuallyHidden>Loading the coach</VisuallyHidden>
      <div className="flex flex-col gap-6 lg:gap-8">
        <Skeleton className="h-56" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    </div>
  );
}

/**
 * "What should I study next, and how?" A plan, a rebalance for a week that went off track, and a
 * short question box. Every answer says whether it came from Gemini or from offline guidance, and
 * nothing changes the student's study data: a plan is only kept when the student chooses Use this plan.
 */
export function CoachView({ onAddEntry }: ViewProps) {
  const { state, hydrated, today, now } = useStudy();
  const data = useDataActions();
  const { toast } = useToast();
  const saved = useSavedPlan();
  const online = useOnline();

  // The summary the coach receives. Built on demand so it always reflects the latest sessions and daily goal.
  const buildDigest = useCallback(() => {
    const digest = buildContextDigest(state, today, now(), { dailyGoal: loadDailyGoal() });
    if (saved) {
      const head = `Saved ${saved.plan.mode} plan, ${planMinutes(saved.plan.days)} minutes over ${saved.plan.days.length} days.`;
      digest.currentPlanSummary = `${head} ${saved.plan.summary}`.slice(0, 240);
    }
    return digest;
  }, [state, today, now, saved]);
  const preview = useMemo(() => (hydrated ? buildDigest() : null), [hydrated, buildDigest]);

  const colors = useMemo(() => sessionSubjectColors(state.sessions), [state.sessions]);
  const subjects = useMemo(() => (preview ? preview.subjectBreakdown.map((row) => row.subject) : []), [preview]);

  const keepPlan = useCallback(
    (plan: SavedPlanBody, source: "ai" | "local") => {
      if (savePlan(plan, source, now())) {
        toast({ title: "Plan saved", description: "It stays on this device until you clear it.", tone: "success" });
      } else {
        toast({
          title: "The plan could not be saved",
          description: "This browser did not let the app store it. Your study data is unchanged.",
          tone: "danger",
        });
      }
    },
    [now, toast],
  );

  if (!hydrated || !preview) return <CoachSkeleton />;

  const hasEntries = state.sessions.length > 0;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {online ? null : (
        <p role="status" className="flex items-start gap-2 text-sm text-ink-muted">
          <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={ICON_STROKE} />
          You are offline. The coach will give local guidance made on your device.
        </p>
      )}

      <Stagger className="flex flex-col gap-6 lg:gap-8">
        <DailyPace minutes={state.weeklyGoalMinutes} />
        {hasEntries ? null : (
          <Card>
            <EmptyState
              icon={FlaskConical}
              title="No sessions yet"
              description="The coach builds plans from your own sessions. Log one, or load fictional sample data to see how it works. Without sessions the coach can only give general first steps."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button onClick={data.requestLoadSample}>
                    <FlaskConical aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
                    Load sample data
                  </Button>
                  {onAddEntry ? (
                    <Button variant="secondary" onClick={onAddEntry}>
                      <Plus aria-hidden className="size-4" strokeWidth={ICON_STROKE} />
                      {NEW_SESSION_LABEL}
                    </Button>
                  ) : null}
                </div>
              }
            />
          </Card>
        )}
        <PlanSection buildDigest={buildDigest} saved={saved} onUse={keepPlan} onClear={clearPlan} colors={colors} />
        <RebalanceSection buildDigest={buildDigest} saved={saved} onUse={keepPlan} colors={colors} />
        <AskSection buildDigest={buildDigest} subjects={subjects} onLogSession={onAddEntry} />
        <DigestDisclosure digest={preview} />
      </Stagger>
      {data.dialogs}
    </div>
  );
}

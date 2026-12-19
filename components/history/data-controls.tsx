"use client";

import { FlaskConical, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useStudy } from "@/components/providers/study-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { buildSampleSessions, buildSampleSyllabus } from "@/lib/sample-data";
import { isSampleSession } from "@/lib/store";
import type { StudySession } from "@/lib/types";
import { sessionsLabel } from "./format";

type Pending =
  | { kind: "load"; sessions: StudySession[] }
  | { kind: "remove" }
  | { kind: "clear" }
  | null;

export interface DataActions {
  sampleCount: number;
  realCount: number;
  /** Adds sample entries. Asks first when real entries exist. */
  requestLoadSample: () => void;
  requestRemoveSample: () => void;
  requestClearAll: () => void;
  /** The confirmation dialogs. Render them once, anywhere. */
  dialogs: ReactNode;
}

/** Sample data and Clear All, each with the confirmation the product rules require. */
export function useDataActions(): DataActions {
  const { state, dispatch, today, now } = useStudy();
  const { toast, dismissAll } = useToast();
  const [pending, setPending] = useState<Pending>(null);

  const sampleCount = state.sessions.filter(isSampleSession).length;
  const realCount = state.sessions.length - sampleCount;

  function loadSample(sessions: StudySession[]) {
    // The sample chapters (sample_ch_...) load with the sessions, so Workspace, History and Analytics all show them.
    dispatch({ type: "LOAD_SAMPLE_DATA", sessions, syllabus: buildSampleSyllabus() });
    toast({
      title: "Sample data loaded",
      description: `${sessionsLabel(sessions.length)} of fictional data added. You can remove them any time.`,
      tone: "success",
    });
  }

  function requestLoadSample() {
    const sessions = buildSampleSessions(today, now());
    if (realCount > 0) setPending({ kind: "load", sessions });
    else loadSample(sessions);
  }

  const dialogs = (
    <>
      <ConfirmDialog
        open={pending?.kind === "load"}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title="Add sample data?"
        description={`This adds ${sessionsLabel(pending?.kind === "load" ? pending.sessions.length : 0)} of fictional sample data next to your ${sessionsLabel(realCount)}. Your own sessions are not changed. Totals, charts and alerts will include the sample sessions until you remove them.`}
        confirmLabel="Add sample data"
        destructive={false}
        onConfirm={() => {
          if (pending?.kind === "load") loadSample(pending.sessions);
        }}
      />
      <ConfirmDialog
        open={pending?.kind === "remove"}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title="Remove sample data?"
        description={`This removes the ${sessionsLabel(sampleCount)} of fictional sample data. Your own sessions stay. You can load the sample data again later.`}
        confirmLabel="Remove sample data"
        onConfirm={() => {
          // An open Undo message could bring a sample session back, so close every message first.
          dismissAll();
          dispatch({ type: "REMOVE_SAMPLE_DATA" });
          toast({ title: "Sample data removed", tone: "success" });
        }}
      />
      <ConfirmDialog
        open={pending?.kind === "clear"}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title="Clear all data?"
        description={`This deletes all ${sessionsLabel(state.sessions.length)} saved in this browser${sampleCount > 0 ? ` (${sampleCount} of them sample data)` : ""}, and resets your weekly goal, exam details, plans and timer settings. This cannot be undone.`}
        confirmLabel="Clear all data"
        onConfirm={() => {
          // An open Undo message could bring a cleared session back, so close every message first.
          dismissAll();
          dispatch({ type: "CLEAR_ALL_DATA" });
          toast({ title: "All data cleared", tone: "success" });
        }}
      />
    </>
  );

  return {
    sampleCount,
    realCount,
    requestLoadSample,
    requestRemoveSample: () => setPending({ kind: "remove" }),
    requestClearAll: () => setPending({ kind: "clear" }),
    dialogs,
  };
}

/** Quiet notice shown while fictional entries are in the data. */
export function SampleBanner({ onRemove }: { onRemove: () => void }) {
  return (
    <Card
      role="status"
      lift={false}
      padding="none"
      className="flex animate-rise-in flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm text-ink-muted"
    >
      <p className="flex min-w-0 items-center gap-2.5">
        <Badge variant="sample">Sample</Badge>
        <span>Sample data is loaded (fictional)</span>
      </p>
      <Button variant="secondary" size="sm" onClick={onRemove}>
        Remove sample data
      </Button>
    </Card>
  );
}

export interface DataControlsProps {
  /** Show Load sample data. False when sample data is already in or there are no sessions yet. */
  canLoadSample: boolean;
  onLoadSample: () => void;
  onClearAll: () => void;
  /** Clear all data is off (but still shown) when there are no sessions to clear. */
  canClear: boolean;
}
/** Where saved data lives, and the controls for loading sample data and clearing everything. */
export function DataControls({ canLoadSample, onLoadSample, onClearAll, canClear }: DataControlsProps) {
  return (
    <section aria-labelledby="your-data-heading" className="border-t border-line pt-6">
      <h2 id="your-data-heading" className="text-sm font-medium text-ink-muted">
        Your data
      </h2>
      <p className="mt-1 max-w-prose text-sm text-ink-subtle">
        Your sessions are stored in this browser on this device, not in an account. If you clear
        this site&apos;s data in your browser settings, your sessions are removed.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canLoadSample ? (
          <Button variant="secondary" onClick={onLoadSample}>
            <FlaskConical aria-hidden className="size-4" />
            Load sample data
          </Button>
        ) : null}
        <Button variant="danger" onClick={onClearAll} disabled={!canClear} aria-disabled={!canClear}>
          <Trash2 aria-hidden className="size-4" />
          Clear all data
        </Button>
      </div>
    </section>
  );
}

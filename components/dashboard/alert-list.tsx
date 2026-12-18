"use client";

import { useEntryDialog } from "@/components/entry/entry-dialog";
import { useStudy } from "@/components/providers/study-provider";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computeAlerts, extendAlertActions, type Alert, type AlertKind } from "@/lib/alerts";
import { groupBySubject } from "@/lib/selectors";
import { ALERT_ACTION_HANDLERS, useAlertActionExtensions, type AlertActionContext } from "./alert-actions";
import { WorkspaceAlertCard, type AlertTone } from "./alert-card";

// Calm tones: nothing here uses the danger style.
const TONES: Record<AlertKind, AlertTone> = {
  inactivity: "warning",
  goal_gap: "info",
  goal_met: "success",
  low_confidence: "info",
};

function alertTitle(kind: AlertKind, subject: string | undefined): string {
  switch (kind) {
    case "inactivity":
      return subject ? `Time to revisit ${subject}` : "Time to revisit a subject";
    case "goal_gap":
      return "Weekly goal";
    case "goal_met":
      return "Weekly goal reached";
    case "low_confidence":
      return subject ? `Confidence is lowest in ${subject}` : "Confidence is lowest in one subject";
  }
}

/** F6: the alerts that the saved entries support right now, each with its real actions. */
export function AlertList() {
  const { state, today } = useStudy();
  const { openNew } = useEntryDialog();
  const extraActions = useAlertActionExtensions();

  const names = new Map(groupBySubject(state.sessions).map((group) => [group.subjectKey, group.subject] as const));
  const context = { openNew, subjectName: (subjectKey: string) => names.get(subjectKey) };
  const alerts = extendAlertActions(computeAlerts(state, today), extraActions);

  if (alerts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line-hover px-4 py-6 text-center text-sm text-ink-subtle">
        No alerts right now.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {alerts.map((alert) => (
        <li key={alert.id}>
          <AlertItem alert={alert} subject={alert.subjectKey ? names.get(alert.subjectKey) : undefined} context={context} />
        </li>
      ))}
    </ul>
  );
}

function AlertItem({
  alert,
  subject,
  context,
}: {
  alert: Alert;
  subject: string | undefined;
  context: AlertActionContext;
}) {
  const actions = alert.actions.flatMap((action) => {
    const handler = ALERT_ACTION_HANDLERS[action.id];
    if (!handler) return []; // No handler yet: show nothing rather than a dead button.
    return [
      <Button
        key={`${action.id}:${action.subjectKey ?? ""}`}
        variant="secondary"
        size="sm"
        aria-label={subject ? `${action.label} for ${subject}` : undefined}
        onClick={() => handler(action, context)}
      >
        {action.id === "log_session" ? <Plus aria-hidden className="size-4" /> : null}
        {action.label}
      </Button>,
    ];
  });

  return (
    <WorkspaceAlertCard tone={TONES[alert.kind]} title={alertTitle(alert.kind, subject)} actions={actions}>
      {alert.message}
    </WorkspaceAlertCard>
  );
}

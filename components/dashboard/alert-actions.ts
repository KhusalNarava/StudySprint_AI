import type { EntryPrefill } from "@/components/entry/entry-dialog";
import type { Alert, AlertAction, AlertActionId } from "@/lib/alerts";

/** What a handler may use. The list builds it once per render. */
export interface AlertActionContext {
  /** Opens the entry form, optionally filled in. */
  openNew: (prefill?: EntryPrefill) => void;
  /** Display name for a subject key, looked up in the saved entries. Undefined when unknown. */
  subjectName: (subjectKey: string) => string | undefined;
}

export type AlertActionHandler = (action: AlertAction, context: AlertActionContext) => void;

/**
 * One handler per action id. An action whose id has no handler here renders nothing
 * (no dead and no disabled button). Phase 3 registers `fix_in_plan` and `ask_coach` in
 * this map, and returns them from `useAlertActionExtensions` below.
 */
export const ALERT_ACTION_HANDLERS: Partial<Record<AlertActionId, AlertActionHandler>> = {
  log_session: (action, context) => {
    // The name comes from the saved entries, never from the alert's text.
    const subject = action.subjectKey ? context.subjectName(action.subjectKey) : undefined;
    context.openNew(subject ? { subject } : undefined);
  },
};

const NO_EXTRA_ACTIONS = (): AlertAction[] => [];

/**
 * Phase 3 hook: the extra actions to show on each alert. Phase 1 and 2 add none.
 * The list passes the returned function to `extendAlertActions` from lib/alerts.
 */
export function useAlertActionExtensions(): (alert: Alert) => AlertAction[] {
  return NO_EXTRA_ACTIONS;
}

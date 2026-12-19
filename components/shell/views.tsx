import {
  BarChart3,
  History,
  LayoutDashboard,
  Sparkles,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { CoachView } from "@/components/coach/coach-view";
import { WorkspaceView } from "@/components/dashboard/workspace-view";
import { HistoryView } from "@/components/history/history-view";
import { TimerView } from "@/components/timer/timer-view";

/** Every destination in the app. Later items add an id here and a row in `views`. */
export type ViewId = "workspace" | "history" | "analytics" | "coach" | "timer";

/** Props the shell passes to every view. */
export interface ViewProps {
  /** Present only when the app can open the study-entry form. */
  onAddEntry?: () => void;
}

export interface ViewDefinition {
  id: ViewId;
  /** Navigation label. Short, no icon-only use. */
  label: string;
  /** Page heading (h1) shown above the view. */
  title: string;
  /** One line under the heading: what the page is for. */
  purpose: string;
  icon: LucideIcon;
  component: ComponentType<ViewProps>;
}

/**
 * The view registry, in navigation order. To plug in a real screen, replace its
 * `component`. To add a destination, extend `ViewId` and add a row.
 */
export const views: readonly ViewDefinition[] = [
  {
    id: "workspace",
    label: "Workspace",
    title: "Study workspace",
    purpose: "What should I do today?",
    icon: LayoutDashboard,
    component: WorkspaceView,
  },
  {
    id: "history",
    label: "History",
    title: "History",
    purpose: "Every session you logged, newest first.",
    icon: History,
    component: HistoryView,
  },
  {
    id: "analytics",
    label: "Analytics",
    title: "Analytics",
    purpose: "How am I doing, and what next?",
    icon: BarChart3,
    component: AnalyticsView,
  },
  {
    id: "coach",
    label: "Coach",
    title: "Coach",
    purpose: "A plan built from your own sessions.",
    icon: Sparkles,
    component: CoachView,
  },
  {
    id: "timer",
    label: "Focus Timer",
    title: "Focus timer",
    purpose: "Focus for a set time, then log it.",
    icon: Timer,
    component: TimerView,
  },
];

export const DEFAULT_VIEW_ID: ViewId = "workspace";

/**
 * Turns a location hash such as "#history" into a ViewId. Anything unknown, empty or
 * odd ("#__proto__", "#constructor", "#%E0%A4%A") falls back to the default view.
 * Everything from "?" on is a query for the view itself ("#history?subject=physics") and
 * is ignored here.
 */
export function resolveViewId(hash: string): ViewId {
  const raw = (hash.startsWith("#") ? hash.slice(1) : hash).split("?")[0];
  const found = views.find((view) => view.id === raw);
  return found ? found.id : DEFAULT_VIEW_ID;
}

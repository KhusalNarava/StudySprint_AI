import {
  BarChart3,
  History,
  LayoutDashboard,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { EmptyState } from "@/components/ui/empty-state";

/** Every destination in the app. Later items add an id here and a row in `views`. */
export type ViewId = "workspace" | "history" | "analytics" | "timer";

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
  icon: LucideIcon;
  component: ComponentType<ViewProps>;
}

function BuildingNotice({
  icon,
  section,
  next,
}: {
  icon: LucideIcon;
  section: string;
  next: string;
}) {
  return (
    <EmptyState
      icon={icon}
      title={`${section} is being built`}
      description={`${next} Nothing has been recorded yet, so there is nothing to show here.`}
    />
  );
}

function WorkspaceView() {
  return (
    <BuildingNotice
      icon={LayoutDashboard}
      section="The study workspace"
      next="Logging a session, weekly progress and alerts will appear here."
    />
  );
}

function HistoryView() {
  return (
    <BuildingNotice
      icon={History}
      section="History"
      next="Your saved study sessions, with filters, will appear here."
    />
  );
}

function AnalyticsView() {
  return (
    <BuildingNotice
      icon={BarChart3}
      section="Analytics"
      next="Charts and insights built from your sessions will appear here."
    />
  );
}

function TimerView() {
  return (
    <BuildingNotice
      icon={Timer}
      section="The focus timer"
      next="A timer that can hand its time over to a new study entry will appear here."
    />
  );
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
    icon: LayoutDashboard,
    component: WorkspaceView,
  },
  {
    id: "history",
    label: "History",
    title: "History",
    icon: History,
    component: HistoryView,
  },
  {
    id: "analytics",
    label: "Analytics",
    title: "Analytics",
    icon: BarChart3,
    component: AnalyticsView,
  },
  {
    id: "timer",
    label: "Focus Timer",
    title: "Focus timer",
    icon: Timer,
    component: TimerView,
  },
];

export const DEFAULT_VIEW_ID: ViewId = "workspace";

/**
 * Turns a location hash such as "#history" into a ViewId. Anything unknown, empty or
 * odd ("#__proto__", "#constructor", "#%E0%A4%A") falls back to the default view.
 */
export function resolveViewId(hash: string): ViewId {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const found = views.find((view) => view.id === raw);
  return found ? found.id : DEFAULT_VIEW_ID;
}

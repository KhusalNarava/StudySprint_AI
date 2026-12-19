import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * One chart style for every chart. Recharts props: spread CHART_AXIS on XAxis/YAxis, CHART_GRID on
 * CartesianGrid, CHART_TOOLTIP on Tooltip. ChartFrame puts the conclusion headline above the plot and
 * the legend under it, so every chart reads the same way.
 */
export const CHART_AXIS = {
  stroke: "var(--chart-grid)",
  tick: { fill: "var(--ink-subtle)", fontSize: "var(--text-xs)" },
  tickLine: false,
  axisLine: false,
} as const;

export const CHART_GRID = {
  stroke: "var(--chart-grid)",
  strokeDasharray: "2 4",
  vertical: false,
} as const;

export const CHART_TOOLTIP = {
  cursor: { fill: "var(--line)" },
  contentStyle: {
    background: "var(--surface-overlay)",
    border: "1px solid var(--line-hover)",
    borderRadius: "var(--radius-md)",
    boxShadow: "var(--shadow-overlay)",
    color: "var(--ink)",
    fontSize: "var(--text-sm)",
  },
  labelStyle: { color: "var(--ink)", fontWeight: 600 },
  itemStyle: { color: "var(--ink-muted)" },
} as const;

export interface LegendItem {
  label: string;
  /** A CSS colour, for example subjectColor("Physics"). */
  color: string;
}

export function ChartLegend({ items, className }: { items: readonly LegendItem[]; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-muted", className)}>
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export interface ChartFrameProps {
  /** One line stating what to conclude, for example "Physics took 42% of your time this week." */
  headline?: ReactNode;
  legend?: readonly LegendItem[];
  /** The plot. Give it a fixed height so the layout does not jump. */
  children: ReactNode;
  className?: string;
}

export function ChartFrame({ headline, legend, children, className }: ChartFrameProps) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-3", className)}>
      {headline ? <figcaption className="text-sm font-medium text-ink">{headline}</figcaption> : null}
      <div className="min-w-0">{children}</div>
      {legend ? <ChartLegend items={legend} /> : null}
    </figure>
  );
}

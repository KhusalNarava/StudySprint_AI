"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { SubjectMinutes } from "@/lib/selectors";
import { wrapLabel } from "@/components/analytics/chart-text";

// Five colours that stay apart for colour-blind readers. They cycle; the label on each bar
// and the table below carry the same facts, so colour is never the only cue.
const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

const ROW_HEIGHT = 40;
const AXIS_HEIGHT = 44;
const TICK_LINE_CHARS = 13;

interface TickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string | number };
}

// Long subject names wrap onto two lines; anything longer is cut in the middle. The full name is in
// the <title> of each label (shown on hover) and in the table below.
function SubjectTick({ x = 0, y = 0, payload }: TickProps) {
  const tickX = Number(x);
  const tickY = Number(y);
  const name = String(payload?.value ?? "");
  const lines = wrapLabel(name, TICK_LINE_CHARS, 2);
  return (
    <text x={tickX} y={tickY} dy={lines.length > 1 ? -2 : 4} textAnchor="end" fontSize={13} fill="var(--ink)">
      <title>{name}</title>
      {lines.map((line, index) => (
        <tspan key={index} x={tickX} dy={index === 0 ? 0 : 15}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
function formatLabel(value: unknown): string {
  return typeof value === "number" ? minutesToHoursLabel(value) : "";
}

/**
 * Study time per subject for the last 7 days: a bar chart with a labelled axis, a value on each
 * bar, and the same numbers as a table for screen readers and anyone who prefers text.
 */
export function SubjectTimeChart({ rows }: { rows: readonly SubjectMinutes[] }) {
  const data = rows.map((row) => ({ subject: row.subject, minutes: row.minutes }));
  const height = data.length * ROW_HEIGHT + AXIS_HEIGHT;

  return (
    <div>
      <div
        role="img"
        aria-label="Bar chart of study time per subject over the last 7 days. The same numbers are in the table below."
        className="w-full min-w-0 overflow-hidden"
        style={{ height }}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height }}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 80, bottom: 4, left: 0 }}
            accessibilityLayer={false}
            barCategoryGap={8}
          >
            <XAxis
              type="number"
              dataKey="minutes"
              allowDecimals={false}
              tick={{ fontSize: 12, fill: "var(--ink-muted)" }}
              stroke="var(--line-strong)"
              label={{
                value: "Time studied (minutes)",
                position: "insideBottom",
                offset: -2,
                fontSize: 12,
                fill: "var(--ink-muted)",
              }}
              height={AXIS_HEIGHT - 4}
            />
            <YAxis
              type="category"
              dataKey="subject"
              width={104}
              tick={SubjectTick}
              stroke="var(--line-strong)"
              interval={0}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-muted)" }}
              formatter={(value) => [formatLabel(value), "Time"]}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--line-strong)",
                borderRadius: 6,
                color: "var(--ink)",
              }}
            />
            <Bar dataKey="minutes" isAnimationActive={false} radius={[0, 4, 4, 0]}>
              {data.map((row, index) => (
                <Cell key={row.subject} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
              <LabelList
                dataKey="minutes"
                position="right"
                formatter={formatLabel}
                fontSize={12}
                fill="var(--ink)"
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-accent underline underline-offset-2">
          View the same data as a table
        </summary>
        <table className="mt-2 w-full border-collapse text-left">
          <caption className="sr-only">Study time per subject, last 7 days</caption>
          <thead>
            <tr className="border-b border-line-strong text-ink-muted">
              <th scope="col" className="py-1.5 pr-3 font-medium">
                Subject
              </th>
              <th scope="col" className="py-1.5 text-right font-medium">
                Time studied
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.subjectKey} className="border-b border-line">
                <th scope="row" className="min-w-0 break-words py-1.5 pr-3 font-normal text-ink">
                  {row.subject}
                </th>
                <td className="tnum py-1.5 text-right text-ink">{minutesToHoursLabel(row.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

"use client";

import {
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatAverage, type EffortConfidenceMatrix, type Quadrant } from "@/lib/analytics";
import { QUADRANT_LABEL, formatTime, plural } from "./format";
import { GlyphShape } from "./quadrant-glyph";

export const MATRIX_CHART_HEIGHT = 380;

// Room under and beside the plot for the axis titles. The y range runs a little past 1 to 5 so
// markers at the ends are not cut off.
const Y_MIN = 0.5;
const Y_MAX = 5.5;
const Y_TICKS = [1, 2, 3, 4, 5];
const MAX_LABEL_CHARS = 14;

interface MatrixPoint {
  subjectKey: string;
  subject: string;
  minutes: number;
  averageConfidence: number;
  sessions: number;
  quadrant: Quadrant;
}

function isMatrixPoint(value: unknown): value is MatrixPoint {
  return (
    typeof value === "object" &&
    value !== null &&
    "subject" in value &&
    "minutes" in value &&
    "averageConfidence" in value &&
    "quadrant" in value
  );
}

// shortcut: long subject names are cut in the chart (the full name is in the tooltip and the
// table). Upgrade to collision-aware labels if charts ever need to show many subjects.
function shortName(name: string): string {
  const chars = [...name];
  return chars.length > MAX_LABEL_CHARS ? `${chars.slice(0, MAX_LABEL_CHARS - 1).join("")}…` : name;
}

function MatrixTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!isMatrixPoint(point)) return null;
  return (
    <div className="max-w-60 rounded-md border border-line-strong bg-surface p-3 text-sm text-ink shadow-overlay">
      <p className="font-semibold">{point.subject}</p>
      <p className="tnum text-ink-muted">
        {formatTime(point.minutes)} in {plural(point.sessions, "session")}
      </p>
      <p className="tnum text-ink-muted">Average confidence {formatAverage(point.averageConfidence)} out of 5</p>
      <p className="mt-1">{QUADRANT_LABEL[point.quadrant]}</p>
    </div>
  );
}

export interface MatrixChartProps {
  matrix: EffortConfidenceMatrix;
}

/**
 * The scatter chart: minutes studied (x) against average confidence (y), one marker per
 * subject. Quadrant lines come from the library's median and thresholds. The chart is
 * decoration for the sighted; the table beside it holds the same numbers for everyone.
 */
export function MatrixChart({ matrix }: MatrixChartProps) {
  const points: MatrixPoint[] = matrix.subjects.map((subject) => ({
    subjectKey: subject.subjectKey,
    subject: subject.subject,
    minutes: subject.minutes,
    averageConfidence: subject.averageConfidence,
    sessions: subject.sessions,
    quadrant: subject.quadrant,
  }));
  const largest = Math.max(matrix.medianMinutes, ...points.map((point) => point.minutes));
  const xMax = Math.max(60, Math.ceil((largest * 1.25) / 30) * 30);
  const { medianMinutes, lowThreshold, highThreshold } = matrix;

  return (
    <div
      className={
        "h-[380px] w-full min-w-0 " +
        "[&_.recharts-cartesian-axis-tick-value]:fill-ink-muted [&_.recharts-cartesian-axis-tick-value]:text-xs " +
        "[&_.recharts-label]:fill-ink-muted [&_.recharts-label]:text-xs " +
        "[&_.recharts-cartesian-axis-line]:stroke-line-strong [&_.recharts-cartesian-axis-tick-line]:stroke-line-strong " +
        "[&_.recharts-cartesian-grid_line]:stroke-line [&_.recharts-reference-line-line]:stroke-ink-muted"
      }
    >
      <ResponsiveContainer
        width="100%"
        height={MATRIX_CHART_HEIGHT}
        initialDimension={{ width: 640, height: MATRIX_CHART_HEIGHT }}
      >
        <ScatterChart accessibilityLayer={false} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="minutes"
            name="Minutes studied"
            domain={[0, xMax]}
            allowDecimals={false}
            height={52}
            label={{ value: "Time studied in this window (minutes)", position: "insideBottom", offset: 0 }}
          />
          <YAxis
            type="number"
            dataKey="averageConfidence"
            name="Average confidence"
            domain={[Y_MIN, Y_MAX]}
            ticks={Y_TICKS}
            width={52}
            label={{ value: "Average confidence (1 to 5)", angle: -90, position: "insideLeft", offset: 12, style: { textAnchor: "middle" } }}
          />
          <ReferenceArea x1={0} x2={medianMinutes} y1={highThreshold} y2={Y_MAX} fill="none" stroke="none" label={{ value: QUADRANT_LABEL.high_efficiency, position: "insideTopLeft" }} />
          <ReferenceArea x1={medianMinutes} x2={xMax} y1={highThreshold} y2={Y_MAX} fill="none" stroke="none" label={{ value: QUADRANT_LABEL.stronghold, position: "insideTopRight" }} />
          <ReferenceArea x1={0} x2={medianMinutes} y1={Y_MIN} y2={lowThreshold} fill="none" stroke="none" label={{ value: QUADRANT_LABEL.neglected_risk, position: "insideBottomLeft" }} />
          <ReferenceArea x1={medianMinutes} x2={xMax} y1={Y_MIN} y2={lowThreshold} fill="none" stroke="none" label={{ value: QUADRANT_LABEL.effort_trap, position: "insideBottomRight" }} />
          <ReferenceLine x={medianMinutes} strokeDasharray="6 4" label={{ value: `Median ${formatTime(medianMinutes)}`, position: "insideTopRight" }} />
          <ReferenceLine y={lowThreshold} strokeDasharray="6 4" label={{ value: `Low: ${formatAverage(lowThreshold)}`, position: "insideBottomRight" }} />
          <ReferenceLine y={highThreshold} strokeDasharray="6 4" label={{ value: `High: ${formatAverage(highThreshold)}`, position: "insideBottomRight" }} />
          <Tooltip content={MatrixTooltip} cursor={false} isAnimationActive={false} />
          <Scatter
            data={points}
            isAnimationActive={false}
            shape={(shape) => {
              const point = shape.payload;
              if (!isMatrixPoint(point) || shape.cx === undefined || shape.cy === undefined) return <g />;
              const labelOnLeft = point.minutes > xMax * 0.7;
              return (
                <g>
                  <GlyphShape quadrant={point.quadrant} cx={shape.cx} cy={shape.cy} r={7} />
                  <text
                    x={shape.cx + (labelOnLeft ? -14 : 14)}
                    y={shape.cy}
                    dominantBaseline="central"
                    textAnchor={labelOnLeft ? "end" : "start"}
                    className="fill-ink text-xs font-medium"
                  >
                    {shortName(point.subject)}
                  </text>
                </g>
              );
            }}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

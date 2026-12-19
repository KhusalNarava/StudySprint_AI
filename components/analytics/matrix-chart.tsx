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
import { CHART_AXIS, CHART_GRID } from "@/components/system/chart-frame";
import { usePrefersReducedMotion } from "@/components/system/motion";
import { formatAverage, type EffortConfidenceMatrix, type Quadrant } from "@/lib/analytics";
import { subjectColorVar, type SubjectColorMap } from "@/lib/subject-color";
import { CHART_TEXT_FILL, truncateMiddle } from "./chart-text";
import { formatTime, plural } from "./format";
import { QUADRANT_LABEL, QUADRANT_TONE } from "./labels";
import { GlyphShape } from "./quadrant-glyph";

export const MATRIX_CHART_HEIGHT = 380;

// The y range runs a little past 1 to 5 so markers at the ends are not cut off.
const Y_MIN = 0.5;
const Y_MAX = 5.5;
const Y_TICKS = [1, 2, 3, 4, 5];
const MAX_LABEL_CHARS = 22;
const MAX_LABEL_CHARS_COMPACT = 12;
// Quadrants are tinted with their semantic colour at about 8%.
const TINT_OPACITY = 0.08;
// Every piece of text inside the chart takes the subtle ink token, so it never falls back to library greys.
// Size comes from the type scale (text-xs on the wrapper below), never from a number here.
const AXIS_TICK = { fill: CHART_TEXT_FILL };
const AXIS_LABEL = { fill: CHART_TEXT_FILL };
// Quadrant dividers one step stronger than the grid and dashed.
const DIVIDER_STROKE = "var(--line-strong)";

interface MatrixPoint {
  subjectKey: string;
  subject: string;
  minutes: number;
  averageConfidence: number;
  sessions: number;
  quadrant: Quadrant;
  color: string;
}

function isMatrixPoint(value: unknown): value is MatrixPoint {
  return (
    typeof value === "object" &&
    value !== null &&
    "subject" in value &&
    "minutes" in value &&
    "averageConfidence" in value &&
    "quadrant" in value &&
    "color" in value
  );
}

// Where a marker's name was drawn, so a later name that would sit on top of it moves up or down.
interface LabelBox {
  left: number;
  right: number;
  y: number;
}

const LABEL_ROW_PX = 14;
const LABEL_CHAR_PX = 7;
const LABEL_OFFSETS = [0, 1, -1, 2, -2, 3, -3];

// Picks the first row (straight across, then one up or down, ...) where this name does not touch
// an earlier name. shortcut: widths are estimated from the character count; upgrade to measured text if fonts change.
function placeLabel(index: number, boxes: Map<number, LabelBox>, cx: number, cy: number, chars: number, onLeft: boolean, gap: number) {
  const width = chars * LABEL_CHAR_PX;
  const left = onLeft ? cx - gap - width : cx + gap;
  const right = left + width;
  let y = cy;
  for (const step of LABEL_OFFSETS) {
    y = cy + step * LABEL_ROW_PX;
    const clash = Array.from(boxes.entries()).some(
      ([other, box]) => other < index && box.left < right && left < box.right && Math.abs(box.y - y) < LABEL_ROW_PX,
    );
    if (!clash) break;
  }
  boxes.set(index, { left, right, y });
  return y;
}

function MatrixTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!isMatrixPoint(point)) return null;
  return (
    <div className="max-w-60 rounded-lg border border-line-hover bg-surface-overlay p-3 text-sm text-ink shadow-overlay">
      <p className="flex items-center gap-2 break-words font-semibold">
        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: point.color }} />
        {point.subject}
      </p>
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
  /** Shorter plot on a phone. Defaults to the desktop height. */
  height?: number;
  /**
   * Phone layout: shorter marker names, no y-axis title, and no group names or median/low/high captions inside
   * the plot (the section writes them under the chart instead). The chart is described by its figure caption.
   */
  compact?: boolean;
  /** Colours for the subjects drawn together (see subjectColorMap). Without it each name uses its own hash. */
  colors?: SubjectColorMap;
}

/**
 * The scatter chart: minutes studied (x) against average confidence (y), one marker per
 * subject, in the subject's colour. The marker shape names the group. Quadrants are tinted about 8% in
 * their semantic colour, and the lines come from the library's median and thresholds. The chart is
 * decoration for the sighted; the table beside it holds the same numbers for everyone.
 *
 * Markers pop in with the scale-in motion token, one after another. That is CSS (transform and
 * opacity), and both the global prefers-reduced-motion rule and `reduced` below switch it off. The
 * Recharts animation stays off on purpose: it would re-run the label placement on every frame.
 */
export function MatrixChart({ matrix, height = MATRIX_CHART_HEIGHT, compact = false, colors }: MatrixChartProps) {
  const reduced = usePrefersReducedMotion();
  const points: MatrixPoint[] = matrix.subjects.map((subject) => ({
    subjectKey: subject.subjectKey,
    subject: subject.subject,
    minutes: subject.minutes,
    averageConfidence: subject.averageConfidence,
    sessions: subject.sessions,
    quadrant: subject.quadrant,
    color: subjectColorVar(subject.subject, colors),
  }));
  const largest = Math.max(matrix.medianMinutes, ...points.map((point) => point.minutes));
  const xMax = Math.max(60, Math.ceil((largest * 1.25) / 30) * 30);
  const { medianMinutes, lowThreshold, highThreshold } = matrix;
  // Filled in order while the markers are drawn, so each name can step aside from the ones before it.
  const labelBoxes = new Map<number, LabelBox>();
  const markerRadius = compact ? 6 : 7;
  const labelGap = markerRadius + 7;
  const maxLabelChars = compact ? MAX_LABEL_CHARS_COMPACT : MAX_LABEL_CHARS;
  const areaLabel = (quadrant: Quadrant, position: "insideTopLeft" | "insideTopRight" | "insideBottomLeft" | "insideBottomRight") =>
    compact ? undefined : { value: QUADRANT_LABEL[quadrant], position, ...AXIS_LABEL };

  return (
    <div
      className={
        "w-full min-w-0 animate-fade-in overflow-hidden " +
        "[&_.recharts-cartesian-axis-tick-value]:text-xs [&_.recharts-label]:text-xs " +
        "[&_.recharts-cartesian-axis-line]:stroke-line [&_.recharts-label]:font-medium"
      }
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height={height} initialDimension={{ width: 640, height }}>
        <ScatterChart accessibilityLayer={false} margin={{ top: 12, right: compact ? 12 : 20, bottom: 8, left: compact ? 4 : 12 }}>
          <CartesianGrid {...CHART_GRID} />
          <XAxis
            {...CHART_AXIS}
            type="number"
            dataKey="minutes"
            name="Minutes studied"
            domain={[0, xMax]}
            allowDecimals={false}
            height={compact ? 44 : 52}
            tick={AXIS_TICK}
            tickMargin={4}
            label={{ value: "Time studied in this window (minutes)", position: "insideBottom", offset: 0, ...AXIS_LABEL }}
          />
          <YAxis
            {...CHART_AXIS}
            type="number"
            dataKey="averageConfidence"
            name="Average confidence"
            domain={[Y_MIN, Y_MAX]}
            ticks={Y_TICKS}
            width={compact ? 32 : 52}
            tick={AXIS_TICK}
            tickMargin={4}
            label={
              compact
                ? undefined
                : { value: "Average confidence (1 to 5)", angle: -90, position: "insideLeft", offset: 12, style: { textAnchor: "middle" }, ...AXIS_LABEL }
            }
          />
          <ReferenceArea x1={0} x2={medianMinutes} y1={highThreshold} y2={Y_MAX} fill={QUADRANT_TONE.high_efficiency} fillOpacity={TINT_OPACITY} stroke="none" label={areaLabel("high_efficiency", "insideTopLeft")} />
          <ReferenceArea x1={medianMinutes} x2={xMax} y1={highThreshold} y2={Y_MAX} fill={QUADRANT_TONE.stronghold} fillOpacity={TINT_OPACITY} stroke="none" label={areaLabel("stronghold", "insideTopRight")} />
          <ReferenceArea x1={0} x2={medianMinutes} y1={Y_MIN} y2={lowThreshold} fill={QUADRANT_TONE.neglected_risk} fillOpacity={TINT_OPACITY} stroke="none" label={areaLabel("neglected_risk", "insideBottomLeft")} />
          <ReferenceArea x1={medianMinutes} x2={xMax} y1={Y_MIN} y2={lowThreshold} fill={QUADRANT_TONE.effort_trap} fillOpacity={TINT_OPACITY} stroke="none" label={areaLabel("effort_trap", "insideBottomRight")} />
          <ReferenceLine x={medianMinutes} stroke={DIVIDER_STROKE} strokeDasharray="4 4" label={compact ? undefined : { value: `Median ${formatTime(medianMinutes)}`, position: "insideTopLeft", ...AXIS_LABEL }} />
          <ReferenceLine y={lowThreshold} stroke={DIVIDER_STROKE} strokeDasharray="4 4" label={compact ? undefined : { value: `Low: ${formatAverage(lowThreshold)}`, position: "insideBottomRight", ...AXIS_LABEL }} />
          <ReferenceLine y={highThreshold} stroke={DIVIDER_STROKE} strokeDasharray="4 4" label={compact ? undefined : { value: `High: ${formatAverage(highThreshold)}`, position: "insideBottomRight", ...AXIS_LABEL }} />
          <Tooltip content={MatrixTooltip} cursor={false} isAnimationActive={!reduced} />
          <Scatter
            data={points}
            isAnimationActive={false}
            shape={(shape) => {
              const point = shape.payload;
              if (!isMatrixPoint(point) || shape.cx === undefined || shape.cy === undefined) return <g />;
              const index = points.indexOf(point);
              const labelOnLeft = point.minutes > xMax * 0.7;
              const shown = truncateMiddle(point.subject, maxLabelChars);
              const labelY = placeLabel(index, labelBoxes, shape.cx, shape.cy, [...shown].length, labelOnLeft, labelGap);
              return (
                <g
                  className="origin-center animate-scale-in [transform-box:fill-box]"
                  style={{ animationDelay: reduced ? undefined : `calc(var(--duration-fast) * ${Math.max(index, 0)})` }}
                >
                  <GlyphShape quadrant={point.quadrant} cx={shape.cx} cy={shape.cy} r={markerRadius} color={point.color} />
                  <text
                    x={shape.cx + (labelOnLeft ? -labelGap : labelGap)}
                    y={labelY}
                    dominantBaseline="central"
                    textAnchor={labelOnLeft ? "end" : "start"}
                    className="text-xs font-medium"
                    fill="var(--ink)"
                    stroke="var(--surface)"
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    <title>{point.subject}</title>
                    {shown}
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

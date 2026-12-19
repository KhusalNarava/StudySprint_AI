import type { Quadrant } from "@/lib/analytics";

// Legend markers take the group's semantic colour. Colour is never the only cue: every group also has
// its own marker shape and a written name. Placed groups are a soft tint inside a solid outline.
const GLYPH_CLASS: Record<Quadrant, string> = {
  effort_trap: "fill-warning/30 stroke-warning",
  neglected_risk: "fill-danger/30 stroke-danger",
  stronghold: "fill-success/30 stroke-success",
  high_efficiency: "fill-accent/30 stroke-accent",
  // Hollow, so "not placed yet" reads differently from every placed group.
  developing: "fill-surface stroke-ink-subtle",
};

const PLACED_FILL_OPACITY = 0.4;
const UNPLACED_FILL_OPACITY = 0.1;

export interface GlyphShapeProps {
  quadrant: Quadrant;
  cx: number;
  cy: number;
  /** Half the marker width in px. */
  r: number;
  /** A CSS colour (a subject colour). When given it replaces the group colour; the shape still names the group. */
  color?: string;
}

/** The marker itself, as SVG elements centred on cx, cy. Used by the chart and the legend. */
export function GlyphShape({ quadrant, cx, cy, r, color }: GlyphShapeProps) {
  const className = color ? undefined : GLYPH_CLASS[quadrant];
  const style = color
    ? {
        fill: color,
        fillOpacity: quadrant === "developing" ? UNPLACED_FILL_OPACITY : PLACED_FILL_OPACITY,
        stroke: color,
      }
    : undefined;
  const common = { className, style };
  switch (quadrant) {
    case "effort_trap": {
      const points = `${cx},${cy - r * 1.2} ${cx + r * 1.15},${cy + r} ${cx - r * 1.15},${cy + r}`;
      return <polygon points={points} strokeWidth={1.5} {...common} />;
    }
    case "neglected_risk": {
      const d = r * 1.3;
      const points = `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
      return <polygon points={points} strokeWidth={1.5} {...common} />;
    }
    case "stronghold":
      return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} strokeWidth={1.5} {...common} />;
    case "high_efficiency":
      return <circle cx={cx} cy={cy} r={r} strokeWidth={1.5} {...common} />;
    case "developing":
      return <circle cx={cx} cy={cy} r={r} strokeWidth={2} {...common} />;
  }
}

/** A small stand-alone marker for the legend and the table. Decorative: the name is always written next to it. */
export function QuadrantGlyph({ quadrant }: { quadrant: Quadrant }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width={16} height={16} className="shrink-0">
      <GlyphShape quadrant={quadrant} cx={10} cy={10} r={6} />
    </svg>
  );
}

import type { Quadrant } from "@/lib/analytics";

// Colour comes from the chart tokens. Colour is never the only cue: every group also has its own
// marker shape and a written name. Placed groups are a soft tint inside a solid outline.
const GLYPH_CLASS: Record<Quadrant, string> = {
  effort_trap: "fill-chart-2/30 stroke-chart-2",
  neglected_risk: "fill-chart-4/30 stroke-chart-4",
  stronghold: "fill-chart-3/30 stroke-chart-3",
  high_efficiency: "fill-chart-1/30 stroke-chart-1",
  // Hollow, so "not placed yet" reads differently from every placed group.
  developing: "fill-surface stroke-ink-subtle",
};

export interface GlyphShapeProps {
  quadrant: Quadrant;
  cx: number;
  cy: number;
  /** Half the marker width in px. */
  r: number;
}

/** The marker itself, as SVG elements centred on cx, cy. Used by the chart and the legend. */
export function GlyphShape({ quadrant, cx, cy, r }: GlyphShapeProps) {
  const className = GLYPH_CLASS[quadrant];
  switch (quadrant) {
    case "effort_trap": {
      const points = `${cx},${cy - r * 1.2} ${cx + r * 1.15},${cy + r} ${cx - r * 1.15},${cy + r}`;
      return <polygon points={points} strokeWidth={1.5} className={className} />;
    }
    case "neglected_risk": {
      const d = r * 1.3;
      const points = `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
      return <polygon points={points} strokeWidth={1.5} className={className} />;
    }
    case "stronghold":
      return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} strokeWidth={1.5} className={className} />;
    case "high_efficiency":
      return <circle cx={cx} cy={cy} r={r} strokeWidth={1.5} className={className} />;
    case "developing":
      return <circle cx={cx} cy={cy} r={r} strokeWidth={2} className={className} />;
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

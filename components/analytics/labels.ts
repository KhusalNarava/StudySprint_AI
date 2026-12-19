import type { Quadrant } from "@/lib/analytics";

// Plain-language names for the group ids in lib/analytics (owner glossary, design-notes.md).
// The ids stay as they are in lib; only the words shown to the student live here.
export const QUADRANT_LABEL: Record<Quadrant, string> = {
  effort_trap: "High effort, low confidence",
  neglected_risk: "Low effort, low confidence",
  stronghold: "Strong",
  high_efficiency: "Efficient",
  developing: "Not enough data yet",
};

/** One short plain-words meaning for each group, used in the legend. */
export const QUADRANT_MEANING: Record<Quadrant, string> = {
  effort_trap: "more time than the median, low confidence",
  neglected_risk: "less time than the median, low confidence",
  stronghold: "more time than the median, high confidence",
  high_efficiency: "less time than the median, high confidence",
  developing: "middle confidence, or too little data to place",
};

export const QUADRANT_ORDER: readonly Quadrant[] = [
  "effort_trap",
  "neglected_risk",
  "stronghold",
  "high_efficiency",
  "developing",
];

/**
 * Semantic colour for each group's tint and legend marker. Colour is never the only cue: each group
 * also has its own marker shape and a written name.
 */
export const QUADRANT_TONE: Record<Quadrant, string> = {
  effort_trap: "var(--warning)",
  neglected_risk: "var(--danger)",
  stronghold: "var(--success)",
  high_efficiency: "var(--accent)",
  developing: "var(--ink-subtle)",
};

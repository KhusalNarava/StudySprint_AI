import {
  formatAverage,
  type AnalyticsWindow,
  type EffortConfidenceMatrix,
  type MatrixSubject,
  type Quadrant,
  type TrajectoryDirection,
} from "@/lib/analytics";
import { parseLocalDate } from "@/lib/date";
import { minutesToHoursLabel } from "@/lib/schemas";

// Fixed English month names, so the wording never depends on the browser's locale.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** "19 Nov", or "19 Nov 2026" with the year. Falls back to the key itself. */
export function formatDay(dateKey: string, withYear: boolean): string {
  const date = parseLocalDate(dateKey);
  if (!date) return dateKey;
  const text = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return withYear ? `${text} ${date.getFullYear()}` : text;
}

/** "Last 30 days: 19 Nov to 18 Dec". The year is added to both dates when they differ. */
export function formatWindowSentence(window: AnalyticsWindow): string {
  const sameYear = window.start.slice(0, 4) === window.end.slice(0, 4);
  return `Last ${window.days} days: ${formatDay(window.start, !sameYear)} to ${formatDay(window.end, !sameYear)}`;
}

/** "45 min", "1 h", "1 h 30 min". A half minute (a median) is shown as it is. */
export function formatTime(minutes: number): string {
  return Number.isInteger(minutes) ? minutesToHoursLabel(minutes) : `${formatAverage(minutes)} min`;
}

export function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

export const QUADRANT_LABEL: Record<Quadrant, string> = {
  effort_trap: "Effort Trap",
  neglected_risk: "Neglected Risk",
  stronghold: "Stronghold",
  high_efficiency: "High Efficiency",
  developing: "Developing / not enough data",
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

/** Why one subject sits where it does, in plain words, using this window's numbers. */
export function describeMatrixReason(subject: MatrixSubject, matrix: EffortConfidenceMatrix): string {
  const average = formatAverage(subject.averageConfidence);
  const time = formatTime(subject.minutes);
  const median = formatTime(matrix.medianMinutes);
  const low = formatAverage(matrix.lowThreshold);
  const high = formatAverage(matrix.highThreshold);
  switch (subject.reason) {
    case "not_enough_data":
      return subject.sessions < matrix.minSessionsPerSubject
        ? `Only ${plural(subject.sessions, "session")} in this window. At least ${matrix.minSessionsPerSubject} are needed to place a subject.`
        : `Fewer than ${matrix.minSubjects} subjects have ${matrix.minSessionsPerSubject} or more sessions in this window, so none is placed yet.`;
    case "middle_confidence":
      return `Average confidence ${average} is between ${low} and ${high}.`;
    case "high_effort_low_confidence":
      return `${time} is at or above the median of ${median}, and average confidence ${average} is ${low} or lower.`;
    case "low_effort_low_confidence":
      return `${time} is below the median of ${median}, and average confidence ${average} is ${low} or lower.`;
    case "high_effort_high_confidence":
      return `${time} is at or above the median of ${median}, and average confidence ${average} is ${high} or higher.`;
    case "low_effort_high_confidence":
      return `${time} is below the median of ${median}, and average confidence ${average} is ${high} or higher.`;
  }
}

export const DIRECTION_LABEL: Record<TrajectoryDirection, string> = {
  improving: "Improving",
  flat: "Flat",
  declining: "Declining",
};

/** "+0.67", "-0.33", "0". */
export function formatDelta(delta: number): string {
  const text = formatAverage(Math.abs(delta));
  if (text === "0") return "0";
  return `${delta > 0 ? "+" : "-"}${text}`;
}

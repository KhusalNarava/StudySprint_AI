import {
  formatAverage,
  type AnalyticsWindow,
  type EffortConfidenceMatrix,
  type MatrixSubject,
  type Quadrant,
  type TrajectoryDirection,
} from "@/lib/analytics";
import { formatDisplayDate } from "@/lib/date";
import { minutesToHoursLabel } from "@/lib/schemas";

/** "Last 30 days: Nov 19, 2026 to Dec 18, 2026". Dates are written like everywhere else in the app. */
export function formatWindowSentence(window: AnalyticsWindow): string {
  return `Last ${window.days} days: ${formatDisplayDate(window.start)} to ${formatDisplayDate(window.end)}`;
}

/** "45 min", "1 h", "1 h 30 min". A half minute (a median) is shown as it is. */
export function formatTime(minutes: number): string {
  return Number.isInteger(minutes) ? minutesToHoursLabel(minutes) : `${formatAverage(minutes)} min`;
}

export function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** "A", "A and B", "A, B and 2 more". */
export function joinNames(names: readonly string[], max = 2): string {
  if (names.length <= 1) return names.join("");
  if (names.length <= max) return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${names.slice(0, max).join(", ")} and ${names.length - max} more`;
}

/** One line saying what the chart shows, from the library's groups. Only what the numbers say, never a cause. */
export function matrixConclusion(matrix: EffortConfidenceMatrix): string {
  const named = (quadrant: Quadrant) => matrix.subjects.filter((s) => s.quadrant === quadrant).map((s) => s.subject);
  if (matrix.subjects.length === 0) return "No sessions in this window yet.";
  if (matrix.subjects.every((s) => s.reason === "not_enough_data")) {
    return "Not enough data yet to place your subjects into groups.";
  }
  const trap = named("effort_trap");
  if (trap.length > 0) return `${joinNames(trap)} got a lot of time, but your confidence is still low.`;
  const neglected = named("neglected_risk");
  if (neglected.length > 0) return `${joinNames(neglected)} got little time, and your confidence is low.`;
  const strong = [...named("stronghold"), ...named("high_efficiency")];
  if (strong.length > 0) return `Your confidence in ${joinNames(strong)} matches the time you spend.`;
  return "Your subjects sit in the middle: no clear gap between time and confidence.";
}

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

import { parseLocalDate } from "@/lib/date";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { StudySession } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "17 Dec 2026" in the student's own language and order. Falls back to the key itself. */
export function formatDisplayDate(dateKey: string): string {
  const date = parseLocalDate(dateKey);
  return date ? dateFormat.format(date) : dateKey;
}

export function entriesLabel(count: number): string {
  return count === 1 ? "1 entry" : `${count} entries`;
}

/** "90 min" and, from one hour up, the same time as hours and minutes ("1 h 30 min"). */
export function formatMinutes(minutes: number): { minutes: string; hours: string | null } {
  return {
    minutes: `${minutes} min`,
    hours: minutes >= 60 ? minutesToHoursLabel(minutes) : null,
  };
}

/** Plain words for the rating column, for example "3 of 5" or "self 3, verified 4". */
export function formatConfidence(session: StudySession): string {
  const self = session.selfReportedConfidence;
  return session.verifiedConfidence !== undefined
    ? `self ${self}, verified ${session.verifiedConfidence} (out of 5)`
    : `${self} of 5 (self-reported)`;
}

/** Names one entry in a control label, for example "Mathematics on 17 Dec 2026". */
export function describeEntry(session: StudySession): string {
  return `${session.subject} on ${formatDisplayDate(session.date)}`;
}

import { formatDisplayDate } from "@/lib/date";
import { minutesToHoursLabel } from "@/lib/schemas";
import type { StudySession } from "@/lib/types";

export { formatDisplayDate };

export function entriesLabel(count: number): string {
  return count === 1 ? "1 entry" : `${count} entries`;
}

/** One value: "45 min" under an hour, "1 h" or "1 h 30 min" from one hour up. */
export function formatMinutes(minutes: number): string {
  return minutesToHoursLabel(minutes);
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

import { formatDisplayDate } from "@/lib/date";
import { minutesToHoursLabel } from "@/lib/schemas";
import { titleCaseSubject } from "@/lib/subject-name";
import type { StudySession } from "@/lib/types";

export { formatDisplayDate };

/** "1 session" or "3 sessions" (the owner's glossary: Entries became Sessions). */
export function sessionsLabel(count: number): string {
  return count === 1 ? "1 session" : `${count} sessions`;
}

/** One value: "45 min" under an hour, "1 h" or "1 h 30 min" from one hour up. */
export function formatMinutes(minutes: number): string {
  return minutesToHoursLabel(minutes);
}

/** Plain words for screen readers and tooltips, for example "3 of 5" or "self 3, verified 4". */
export function formatConfidence(session: StudySession): string {
  const self = session.selfReportedConfidence;
  return session.verifiedConfidence !== undefined
    ? `self ${self}, verified ${session.verifiedConfidence} (out of 5)`
    : `${self} of 5 (self-reported)`;
}

/** The short form shown in the row: "3/5", or "2 to 4/5" when a verified reading exists. */
export function formatConfidenceShort(session: StudySession): string {
  const self = session.selfReportedConfidence;
  return session.verifiedConfidence !== undefined
    ? `${self} \u2192 ${session.verifiedConfidence}/5`
    : `${self}/5`;
}

/** Names one session in a control label, for example "Mathematics on 17 Dec 2026". */
export function describeSession(session: StudySession): string {
  return `${titleCaseSubject(session.subject)} on ${formatDisplayDate(session.date)}`;
}

// Independent checks for the domain rules.
// Calendar math uses Date.UTC component fields, never new Date("YYYY-MM-DD").

import type { Confidence, StudySession } from "@/lib/types";

export const TODAY = "2026-12-18";
export const NOW = new Date(2026, 11, 18, 12, 0, 0);

export function oracleKey(subject: string): string {
  return subject.trim().replace(/\s+/g, " ").toLowerCase();
}

export function oracleShift(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

export function oracleDaysBetween(from: string, to: string): number {
  const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
  const [toYear, toMonth, toDay] = to.split("-").map(Number);
  const start = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const end = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((end - start) / 86_400_000);
}

export function oracleValidDate(dateKey: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [year, month, day] = dateKey.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function oracleInWindow(dateKey: string, today: string): boolean {
  if (!oracleValidDate(dateKey) || !oracleValidDate(today)) return false;
  const start = oracleShift(today, -6);
  return dateKey >= start && dateKey <= today;
}

export function session(
  partial: Partial<StudySession> & Pick<StudySession, "id" | "date" | "subject">,
): StudySession {
  const subject = partial.subject;
  return {
    topic: "",
    minutes: 30,
    selfReportedConfidence: 3,
    createdAt: 1,
    updatedAt: 1,
    ...partial,
    subject,
    subjectKey: partial.subjectKey ?? oracleKey(subject),
  };
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const item of Object.values(value as object)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function asConfidence(value: number): Confidence {
  if (value < 1 || value > 5) throw new Error(`confidence out of range: ${value}`);
  return value as Confidence;
}

export interface OracleRow {
  id: string;
  date: string;
  subjectKey: string;
  minutes: number;
  confidence: Confidence;
  verified?: Confidence;
  createdAt: number;
}

export function oracleTotals(rows: readonly OracleRow[], today: string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (!oracleInWindow(row.date, today)) continue;
    totals.set(row.subjectKey, (totals.get(row.subjectKey) ?? 0) + row.minutes);
  }
  return totals;
}

export interface OracleWeak {
  key: string;
  average: number;
  minutes: number;
  last: string;
  lowest: number;
}

export function oracleWeakest(rows: readonly OracleRow[], today: string): OracleWeak | null {
  const groups = new Map<string, { sum: number; count: number; minutes: number; last: string; lowest: number }>();
  for (const row of rows) {
    if (!oracleInWindow(row.date, today)) continue;
    const rating = row.verified ?? row.confidence;
    const current = groups.get(row.subjectKey);
    if (current) {
      current.sum += rating;
      current.count += 1;
      current.minutes += row.minutes;
      current.lowest = Math.min(current.lowest, rating);
      if (row.date > current.last) current.last = row.date;
    } else {
      groups.set(row.subjectKey, {
        sum: rating,
        count: 1,
        minutes: row.minutes,
        last: row.date,
        lowest: rating,
      });
    }
  }
  const ranked = [...groups.entries()]
    .map(([key, value]) => ({
      key,
      average: value.sum / value.count,
      minutes: value.minutes,
      last: value.last,
      lowest: value.lowest,
    }))
    .sort(
      (a, b) =>
        a.average - b.average ||
        a.minutes - b.minutes ||
        a.last.localeCompare(b.last) ||
        a.key.localeCompare(b.key),
    );
  return ranked[0] ?? null;
}

export function oracleInactive(rows: readonly OracleRow[], today: string): Array<{ subjectKey: string; daysInactive: number }> {
  const latest = new Map<string, string>();
  for (const row of rows) {
    const current = latest.get(row.subjectKey);
    if (current === undefined || row.date > current) latest.set(row.subjectKey, row.date);
  }
  return [...latest.entries()]
    .map(([subjectKey, date]) => ({ subjectKey, daysInactive: oracleDaysBetween(date, today) }))
    .filter((item) => item.daysInactive >= 3)
    .sort((a, b) => b.daysInactive - a.daysInactive || a.subjectKey.localeCompare(b.subjectKey));
}

export function oracleHistory(rows: readonly OracleRow[]): string[] {
  return [...rows]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .map((row) => row.id);
}

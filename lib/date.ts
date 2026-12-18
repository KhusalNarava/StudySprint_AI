// Local calendar date helpers. Source: docs/TRD.md section 5.
// A date key is "YYYY-MM-DD" in the student's local calendar.
// Rule: never call new Date("YYYY-MM-DD"). That parses as UTC and can shift the day.
// Day arithmetic uses UTC components only as a calendar counter, so DST and the
// machine's timezone cannot change the result.

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export const MIN_DATE_KEY = "2020-01-01";
export const ROLLING_WINDOW_DAYS = 7;

interface DateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

function readParts(dateKey: string): DateParts | null {
  if (typeof dateKey !== "string") return null;
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

// Local midnight built from numbers. Years 0..99 would map to 1900..1999 in the
// Date constructor, so the year is set explicitly.
function buildLocalDate({ year, month, day }: DateParts): Date {
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

// Days since 1970-01-01 for a calendar date, independent of timezone and DST.
function toDayNumber({ year, month, day }: DateParts): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.round(date.getTime() / MS_PER_DAY);
}

function fromDayNumber(dayNumber: number): string {
  const date = new Date(dayNumber * MS_PER_DAY);
  const year = date.getUTCFullYear();
  if (year < 0 || year > 9999) {
    throw new RangeError("Date is outside the supported range.");
  }
  return `${pad(year, 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

export function formatLocalDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

export function parseLocalDate(dateKey: string): Date | null {
  const parts = readParts(dateKey);
  if (!parts) return null;
  const date = buildLocalDate(parts);
  const roundTrips =
    date.getFullYear() === parts.year &&
    date.getMonth() === parts.month - 1 &&
    date.getDate() === parts.day;
  return roundTrips ? date : null;
}

export function isValidDateKey(dateKey: string): boolean {
  return parseLocalDate(dateKey) !== null;
}

export function todayLocalKey(now: Date = new Date()): string {
  return formatLocalDate(now);
}

// Throws RangeError for an invalid key, a non-integer day count, or a result
// outside years 0000..9999. Callers pass keys that were validated earlier.
export function addLocalDays(dateKey: string, days: number): string {
  const parts = readParts(dateKey);
  if (!parts || !isValidDateKey(dateKey)) {
    throw new RangeError("Invalid date key.");
  }
  if (!Number.isInteger(days)) {
    throw new RangeError("Day count must be a whole number.");
  }
  return fromDayNumber(toDayNumber(parts) + days);
}

// Whole calendar days from `from` to `to` (negative when `to` is earlier).
// Returns NaN when either key is invalid, so comparisons against it are false.
export function daysBetweenLocalDates(from: string, to: string): number {
  const a = readParts(from);
  const b = readParts(to);
  if (!a || !b || !isValidDateKey(from) || !isValidDateKey(to)) return Number.NaN;
  return toDayNumber(b) - toDayNumber(a);
}

const displayDateFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** The one way a date is written for the student, in their own language and order (for example "Dec 17, 2026"). Falls back to the key itself. */
export function formatDisplayDate(dateKey: string): string {
  const date = parseLocalDate(dateKey);
  return date ? displayDateFormat.format(date) : dateKey;
}

// True when both keys are real dates and `from` is after `to`. Date keys sort the same as the days they name.
export function isDateRangeBackwards(from: string, to: string): boolean {
  return isValidDateKey(from) && isValidDateKey(to) && from > to;
}

// Window start: today minus 6 days (inclusive).
export function getRollingSevenDayStart(todayKey: string): string {
  return addLocalDays(todayKey, -(ROLLING_WINDOW_DAYS - 1));
}

// True for today and the 6 preceding days. 7 days ago and any future date are outside.
export function isWithinRollingSevenDays(dateKey: string, todayKey: string): boolean {
  if (!isValidDateKey(dateKey) || !isValidDateKey(todayKey)) return false;
  return dateKey >= getRollingSevenDayStart(todayKey) && dateKey <= todayKey;
}

export function isFutureDate(dateKey: string, todayKey: string): boolean {
  if (!isValidDateKey(dateKey) || !isValidDateKey(todayKey)) return false;
  return dateKey > todayKey;
}

// Valid calendar date and not earlier than the supported history boundary.
export function isSupportedDate(dateKey: string): boolean {
  return isValidDateKey(dateKey) && dateKey >= MIN_DATE_KEY;
}

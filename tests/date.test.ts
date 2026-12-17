import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MIN_DATE_KEY,
  addLocalDays,
  daysBetweenLocalDates,
  formatLocalDate,
  getRollingSevenDayStart,
  isFutureDate,
  isSupportedDate,
  isValidDateKey,
  isWithinRollingSevenDays,
  parseLocalDate,
  todayLocalKey,
} from "../lib/date";

describe("isValidDateKey and parseLocalDate", () => {
  it("accepts real dates including a leap day", () => {
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidDateKey("2026-12-18")).toBe(true);
    expect(isValidDateKey("2000-02-29")).toBe(true);
  });

  it("rejects impossible calendar dates", () => {
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2025-02-29")).toBe(false);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("2026-00-10")).toBe(false);
    expect(isValidDateKey("2026-04-31")).toBe(false);
    expect(isValidDateKey("2026-01-00")).toBe(false);
    expect(isValidDateKey("1900-02-29")).toBe(false);
  });

  it("rejects strings that are not strictly YYYY-MM-DD", () => {
    for (const bad of ["", "2026-1-5", "26-01-05", "2026/01/05", " 2026-01-05", "2026-01-05 ", "2026-01-05T00:00", "abc", "20260105"]) {
      expect(isValidDateKey(bad)).toBe(false);
    }
    expect(isValidDateKey(undefined as unknown as string)).toBe(false);
    expect(isValidDateKey(null as unknown as string)).toBe(false);
    expect(isValidDateKey(20260105 as unknown as string)).toBe(false);
  });

  it("parses to local midnight with the same components", () => {
    const date = parseLocalDate("2026-12-18");
    expect(date).not.toBeNull();
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(11);
    expect(date?.getDate()).toBe(18);
    expect(date?.getHours()).toBe(0);
    expect(parseLocalDate("2026-02-30")).toBeNull();
  });
});

describe("formatLocalDate", () => {
  it("zero pads and uses local components", () => {
    expect(formatLocalDate(new Date(2026, 0, 5, 23, 59, 59))).toBe("2026-01-05");
    expect(formatLocalDate(new Date(2026, 11, 31, 0, 0, 0))).toBe("2026-12-31");
  });

  it("round trips with parseLocalDate", () => {
    for (const key of ["2020-01-01", "2024-02-29", "2026-12-18", "2031-07-09"]) {
      const parsed = parseLocalDate(key);
      expect(parsed && formatLocalDate(parsed)).toBe(key);
    }
  });

  it("todayLocalKey uses the injected clock", () => {
    expect(todayLocalKey(new Date(2026, 5, 7, 23, 30))).toBe("2026-06-07");
  });
});

describe("addLocalDays", () => {
  it("rolls over month and year boundaries", () => {
    expect(addLocalDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addLocalDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addLocalDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addLocalDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addLocalDays("2026-01-31", 1)).toBe("2026-02-01");
  });

  it("handles zero and large offsets", () => {
    expect(addLocalDays("2026-12-18", 0)).toBe("2026-12-18");
    expect(addLocalDays("2026-01-01", 365)).toBe("2027-01-01");
    expect(addLocalDays("2024-01-01", 366)).toBe("2025-01-01");
    expect(addLocalDays("2026-12-18", -6)).toBe("2026-12-12");
  });

  it("throws on an invalid key or a fractional day count", () => {
    expect(() => addLocalDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => addLocalDays("nope", 1)).toThrow(RangeError);
    expect(() => addLocalDays("2026-01-01", 1.5)).toThrow(RangeError);
    expect(() => addLocalDays("9999-12-31", 1)).toThrow(RangeError);
  });
});

describe("daysBetweenLocalDates", () => {
  it("is a signed calendar difference", () => {
    expect(daysBetweenLocalDates("2026-12-18", "2026-12-18")).toBe(0);
    expect(daysBetweenLocalDates("2026-12-18", "2026-12-21")).toBe(3);
    expect(daysBetweenLocalDates("2026-12-21", "2026-12-18")).toBe(-3);
    expect(daysBetweenLocalDates("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetweenLocalDates("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetweenLocalDates("2025-02-28", "2025-03-01")).toBe(1);
  });

  it("counts whole days across DST changes in either direction", () => {
    // US spring forward (2026-03-08) and fall back (2026-11-01); EU 2026-03-29 and 2026-10-25.
    expect(daysBetweenLocalDates("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetweenLocalDates("2026-10-31", "2026-11-02")).toBe(2);
    expect(daysBetweenLocalDates("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetweenLocalDates("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetweenLocalDates("2026-01-01", "2027-01-01")).toBe(365);
  });

  it("returns NaN for invalid input, so threshold checks are false", () => {
    expect(daysBetweenLocalDates("2026-02-30", "2026-03-01")).toBeNaN();
    expect(daysBetweenLocalDates("2026-03-01", "bad")).toBeNaN();
    expect(Number.NaN >= 3).toBe(false);
  });
});

describe("rolling seven day window", () => {
  const today = "2026-12-18";

  it("starts 6 days before today", () => {
    expect(getRollingSevenDayStart(today)).toBe("2026-12-12");
    expect(getRollingSevenDayStart("2027-01-03")).toBe("2026-12-28");
    expect(getRollingSevenDayStart("2024-03-03")).toBe("2024-02-26");
  });

  it("includes today and the 6 preceding days", () => {
    expect(isWithinRollingSevenDays("2026-12-18", today)).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-13", today)).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-12", today)).toBe(true); // exactly 6 days ago
  });

  it("excludes 7 days ago, older dates, and future dates", () => {
    expect(isWithinRollingSevenDays("2026-12-11", today)).toBe(false); // exactly 7 days ago
    expect(isWithinRollingSevenDays("2026-11-01", today)).toBe(false);
    expect(isWithinRollingSevenDays("2026-12-19", today)).toBe(false);
  });

  it("handles a window that crosses a year end", () => {
    expect(isWithinRollingSevenDays("2026-12-28", "2027-01-03")).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-27", "2027-01-03")).toBe(false);
  });

  it("is false for invalid keys", () => {
    expect(isWithinRollingSevenDays("2026-02-30", today)).toBe(false);
    expect(isWithinRollingSevenDays(today, "bad")).toBe(false);
  });
});

describe("future and supported dates", () => {
  it("detects future dates by calendar day", () => {
    expect(isFutureDate("2026-12-19", "2026-12-18")).toBe(true);
    expect(isFutureDate("2026-12-18", "2026-12-18")).toBe(false);
    expect(isFutureDate("2026-12-17", "2026-12-18")).toBe(false);
    expect(isFutureDate("2027-01-01", "2026-12-31")).toBe(true);
  });

  it("enforces the 2020-01-01 history boundary", () => {
    expect(MIN_DATE_KEY).toBe("2020-01-01");
    expect(isSupportedDate("2020-01-01")).toBe(true);
    expect(isSupportedDate("2019-12-31")).toBe(false);
    expect(isSupportedDate("2020-02-30")).toBe(false);
  });
});

// The same checks under zones far from UTC prove there is no UTC drift.
const ZONES: Array<{ zone: string; offsetJan: number }> = [
  { zone: "America/Los_Angeles", offsetJan: 480 },
  { zone: "Asia/Kolkata", offsetJan: -330 },
  { zone: "Pacific/Auckland", offsetJan: -780 },
  { zone: "Pacific/Kiritimati", offsetJan: -840 },
];

describe.each(ZONES)("local dates under TZ=$zone", ({ zone, offsetJan }) => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  it("really runs in that zone", () => {
    expect(new Date(2026, 0, 15, 12).getTimezoneOffset()).toBe(offsetJan);
  });

  it("formats and parses without shifting the day", () => {
    const lateEvening = new Date(2026, 5, 15, 23, 59, 59);
    const earlyMorning = new Date(2026, 5, 16, 0, 0, 1);
    expect(formatLocalDate(lateEvening)).toBe("2026-06-15");
    expect(formatLocalDate(earlyMorning)).toBe("2026-06-16");
    const parsed = parseLocalDate("2026-06-15");
    expect(parsed?.getDate()).toBe(15);
    expect(parsed && formatLocalDate(parsed)).toBe("2026-06-15");
  });

  it("does arithmetic and windows the same as in any other zone", () => {
    expect(addLocalDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addLocalDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetweenLocalDates("2026-03-07", "2026-03-09")).toBe(2);
    expect(daysBetweenLocalDates("2026-10-31", "2026-11-02")).toBe(2);
    expect(daysBetweenLocalDates("2026-01-01", "2027-01-01")).toBe(365);
    expect(getRollingSevenDayStart("2026-12-18")).toBe("2026-12-12");
    expect(isWithinRollingSevenDays("2026-12-12", "2026-12-18")).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-11", "2026-12-18")).toBe(false);
  });
});

import { afterAll, describe, expect, it } from "vitest";
import {
  addLocalDays,
  daysBetweenLocalDates,
  formatLocalDate,
  getRollingSevenDayStart,
  isFutureDate,
  isSupportedDate,
  isValidDateKey,
  isWithinRollingSevenDays,
  parseLocalDate,
} from "@/lib/date";
import { oracleDaysBetween, oracleShift, oracleValidDate, TODAY } from "./support";

const HAND_SHIFTS: Array<[string, number, string]> = [
  ["2024-02-28", 1, "2024-02-29"],
  ["2024-02-29", 1, "2024-03-01"],
  ["2025-02-28", 1, "2025-03-01"],
  ["2026-02-28", 1, "2026-03-01"],
  ["2024-03-01", -1, "2024-02-29"],
  ["2025-03-01", -1, "2025-02-28"],
  ["2026-03-01", -1, "2026-02-28"],
  ["2026-12-31", 1, "2027-01-01"],
  ["2027-01-01", -1, "2026-12-31"],
  ["2026-01-31", 1, "2026-02-01"],
  ["2026-12-18", -6, "2026-12-12"],
  ["2026-12-18", -7, "2026-12-11"],
  ["2027-01-02", -6, "2026-12-27"],
  ["2024-02-29", 0, "2024-02-29"],
];

const INVALID_KEYS = [
  "",
  " ",
  "   ",
  "2026-02-30",
  "2025-02-29",
  "2026-13-01",
  "2026-00-10",
  "2026-1-5",
  "2026-01-05T00:00:00Z",
  "2026-04-31",
  "2026-06-31",
  "2026-11-31",
  "1900-02-29",
  "2026/01/05",
  "18-12-2026",
];

const originalTz = process.env.TZ;

afterAll(() => {
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe("calendar oracle sanity", () => {
  it("matches the hand-worked day shifts", () => {
    expect(oracleShift("2026-12-18", -6)).toBe("2026-12-12");
    expect(oracleShift("2026-12-18", -7)).toBe("2026-12-11");
    expect(oracleShift("2024-02-28", 1)).toBe("2024-02-29");
    expect(oracleDaysBetween("2026-12-12", "2026-12-18")).toBe(6);
    expect(oracleDaysBetween("2026-12-11", "2026-12-18")).toBe(7);
    expect(oracleValidDate("2024-02-29")).toBe(true);
    expect(oracleValidDate("2025-02-29")).toBe(false);
    expect(oracleValidDate("2026-02-30")).toBe(false);
  });
});

describe("local date keys", () => {
  it("accepts real dates and rejects impossible ones", () => {
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidDateKey("2000-02-29")).toBe(true);
    expect(isValidDateKey("2026-01-31")).toBe(true);
    expect(isValidDateKey("2026-04-30")).toBe(true);
    expect(isValidDateKey("2020-01-01")).toBe(true);
    for (const key of INVALID_KEYS) {
      expect(isValidDateKey(key), key).toBe(false);
    }
  });

  it("supports 2020-01-01 and rejects the day before", () => {
    expect(isSupportedDate("2020-01-01")).toBe(true);
    expect(isSupportedDate("2019-12-31")).toBe(false);
    expect(isSupportedDate("2000-02-29")).toBe(false);
    expect(isSupportedDate("2026-02-30")).toBe(false);
    expect(isSupportedDate("")).toBe(false);
  });

  it("rejects tomorrow and accepts today", () => {
    expect(isFutureDate("2026-12-19", TODAY)).toBe(true);
    expect(isFutureDate(TODAY, TODAY)).toBe(false);
    expect(isFutureDate("2026-12-17", TODAY)).toBe(false);
    expect(isFutureDate("2027-01-01", "2026-12-31")).toBe(true);
  });

  it("adds days across leap years and the new year", () => {
    for (const [start, days, expected] of HAND_SHIFTS) {
      expect(addLocalDays(start, days), `${start} ${days}`).toBe(expected);
      expect(oracleShift(start, days)).toBe(expected);
    }
  });

  it("matches the calendar oracle for every day from 2020 through 2028", () => {
    let cursor = "2020-01-01";
    const end = "2028-01-01";
    while (cursor !== end) {
      const next = oracleShift(cursor, 1);
      expect(addLocalDays(cursor, 1)).toBe(next);
      expect(addLocalDays(next, -1)).toBe(cursor);
      expect(daysBetweenLocalDates(cursor, next)).toBe(1);
      expect(daysBetweenLocalDates(next, cursor)).toBe(-1);
      cursor = next;
    }
  });

  it("counts whole calendar days, including the sign", () => {
    expect(daysBetweenLocalDates("2026-12-18", "2026-12-18")).toBe(0);
    expect(daysBetweenLocalDates("2026-12-12", "2026-12-18")).toBe(6);
    expect(daysBetweenLocalDates("2026-12-11", "2026-12-18")).toBe(7);
    expect(daysBetweenLocalDates("2026-12-18", "2026-12-12")).toBe(-6);
    expect(daysBetweenLocalDates("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetweenLocalDates("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetweenLocalDates("2025-02-28", "2025-03-01")).toBe(1);
  });

  it("uses today plus the six days before it", () => {
    expect(getRollingSevenDayStart(TODAY)).toBe("2026-12-12");
    expect(isWithinRollingSevenDays("2026-12-18", TODAY)).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-12", TODAY)).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-11", TODAY)).toBe(false);
    expect(isWithinRollingSevenDays("2026-12-19", TODAY)).toBe(false);
    expect(getRollingSevenDayStart("2027-01-02")).toBe("2026-12-27");
    expect(isWithinRollingSevenDays("2026-12-27", "2027-01-02")).toBe(true);
    expect(isWithinRollingSevenDays("2026-12-26", "2027-01-02")).toBe(false);
    expect(getRollingSevenDayStart("2024-03-01")).toBe("2024-02-24");
    expect(isWithinRollingSevenDays("2024-02-29", "2024-03-06")).toBe(true);
    expect(isWithinRollingSevenDays("2024-02-28", "2024-03-06")).toBe(false);
  });
});

describe("local formatting does not follow UTC", () => {
  const zones = [
    "America/Los_Angeles",
    "Europe/Berlin",
    "Pacific/Auckland",
    "Asia/Kolkata",
    "Pacific/Kiritimati",
    "UTC",
  ];

  it("really changes the process zone, then keeps the local calendar day", () => {
    const seen = new Set<number>();
    for (const zone of zones) {
      process.env.TZ = zone;
      const winter = new Date(2026, 0, 15, 12, 0, 0).getTimezoneOffset();
      const summer = new Date(2026, 6, 15, 12, 0, 0).getTimezoneOffset();
      seen.add(winter);
      if (zone === "Asia/Kolkata") expect(winter).toBe(summer);
      if (zone === "America/Los_Angeles" || zone === "Europe/Berlin" || zone === "Pacific/Auckland") {
        expect(winter, zone).not.toBe(summer);
      }
      if (zone === "UTC") expect(winter).toBe(0);
      if (zone === "Pacific/Kiritimati") expect(winter).toBe(-840);
      if (zone === "Asia/Kolkata") expect(winter).toBe(-330);

      expect(formatLocalDate(new Date(2026, 11, 18, 0, 30, 0)), zone).toBe("2026-12-18");
      expect(formatLocalDate(new Date(2026, 2, 8, 0, 30, 0)), zone).toBe("2026-03-08");
      expect(formatLocalDate(new Date(2026, 2, 8, 12, 0, 0)), zone).toBe("2026-03-08");
      expect(formatLocalDate(new Date(2026, 11, 31, 23, 30, 0)), zone).toBe("2026-12-31");
      expect(formatLocalDate(new Date(2027, 0, 1, 0, 30, 0)), zone).toBe("2027-01-01");

      const parsed = parseLocalDate("2026-12-18");
      expect(parsed, zone).not.toBeNull();
      expect(parsed?.getFullYear(), zone).toBe(2026);
      expect(parsed?.getMonth(), zone).toBe(11);
      expect(parsed?.getDate(), zone).toBe(18);
      expect(parsed?.getHours(), zone).toBe(0);
      expect(formatLocalDate(parsed as Date), zone).toBe("2026-12-18");

      const spring = parseLocalDate("2026-03-08");
      expect(spring?.getFullYear(), zone).toBe(2026);
      expect(spring?.getMonth(), zone).toBe(2);
      expect(spring?.getDate(), zone).toBe(8);

      expect(daysBetweenLocalDates("2026-03-07", "2026-03-09"), zone).toBe(2);
      expect(daysBetweenLocalDates("2026-03-28", "2026-03-30"), zone).toBe(2);
      expect(daysBetweenLocalDates("2026-04-04", "2026-04-06"), zone).toBe(2);
      expect(daysBetweenLocalDates("2026-09-26", "2026-09-28"), zone).toBe(2);
      expect(daysBetweenLocalDates("2026-10-24", "2026-10-26"), zone).toBe(2);
      expect(daysBetweenLocalDates("2026-11-01", "2026-11-02"), zone).toBe(1);
      expect(addLocalDays("2026-03-08", 1), zone).toBe("2026-03-09");
      expect(getRollingSevenDayStart("2026-03-08"), zone).toBe("2026-03-02");
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("returns null for keys that are not a real calendar day", () => {
    for (const key of INVALID_KEYS) {
      expect(parseLocalDate(key), key).toBeNull();
    }
    expect(parseLocalDate("2024-02-29")).not.toBeNull();
  });
});

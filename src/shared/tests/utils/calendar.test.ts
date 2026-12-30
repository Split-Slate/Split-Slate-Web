import { describe, expect, it } from "vitest";

import {
  getCalendarWeeks,
  getCalendarYears,
  parseCalendarDate,
  shiftCalendarDays,
  shiftCalendarMonths,
} from "@/shared/utils/calendar";

describe("calendar", () => {
  it("parses only real four-digit dates", () => {
    expect(parseCalendarDate("2024-02-29")).toEqual({ year: 2024, month: 1, day: 29 });
    expect(parseCalendarDate("0001-01-01")).toEqual({ year: 1, month: 0, day: 1 });
    for (const value of ["", "2026-02-29", "2026-13-01", "0000-01-01", "20-09-2026"])
      expect(parseCalendarDate(value)).toBeNull();
  });

  it("moves by days across month, year, and leap-day boundaries", () => {
    expect(shiftCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftCalendarDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(shiftCalendarDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("moves by months and keeps the day inside shorter months", () => {
    expect(shiftCalendarMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftCalendarMonths("2024-02-29", 12)).toBe("2025-02-28");
    expect(shiftCalendarMonths("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("stops at the supported date limits", () => {
    expect(shiftCalendarDays("0001-01-01", -1)).toBe("0001-01-01");
    expect(shiftCalendarDays("9999-12-31", 1)).toBe("9999-12-31");
    expect(shiftCalendarMonths("0001-01-15", -144)).toBe("0001-01-01");
    expect(shiftCalendarMonths("9999-12-15", 1)).toBe("9999-12-31");
  });

  it("builds six Sunday-first weeks including adjacent days", () => {
    const weeks = getCalendarWeeks(2026, 8);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]).toEqual([
      "2026-08-30",
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
      "2026-09-04",
      "2026-09-05",
    ]);
    expect(getCalendarWeeks(9999, 11).flat()).toContain(null);
  });

  it("pages years in twelves without passing the last year", () => {
    expect(getCalendarYears(1)[0]).toBe(1);
    expect(getCalendarYears(2026)).toHaveLength(12);
    expect(getCalendarYears(2026)).toContain(2026);
    expect(getCalendarYears(9999)).toEqual([9997, 9998, 9999]);
  });
});

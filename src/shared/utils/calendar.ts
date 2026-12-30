export const MIN_CALENDAR_DATE = "0001-01-01";
export const MAX_CALENDAR_DATE = "9999-12-31";
export const YEARS_PER_PAGE = 12;

export interface CalendarDate {
  year: number;
  // Zero-based, matching the native Date API.
  month: number;
  day: number;
}

// Years below 100 need setUTCFullYear: Date.UTC maps them to the 1900s.
const createUtcDate = (year: number, month: number, day: number): Date => {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
};

// UTC arithmetic keeps clock changes from skipping or repeating a day.
const formatUtcDate = (date: Date): string => {
  const year = date.getUTCFullYear();
  if (year < 1) return MIN_CALENDAR_DATE;
  if (year > 9999) return MAX_CALENDAR_DATE;
  return `${String(year).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
};

export const parseCalendarDate = (value: string): CalendarDate | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = createUtcDate(year, month, day);
  return year >= 1 && date.getUTCMonth() === month && date.getUTCDate() === day
    ? { year, month, day }
    : null;
};

export const shiftCalendarDays = (value: string, amount: number): string => {
  const date = parseCalendarDate(value);
  if (!date) return value;
  return formatUtcDate(createUtcDate(date.year, date.month, date.day + amount));
};

export const shiftCalendarMonths = (value: string, amount: number): string => {
  const date = parseCalendarDate(value);
  if (!date) return value;
  const lastDay = createUtcDate(date.year, date.month + amount + 1, 0).getUTCDate();
  return formatUtcDate(createUtcDate(date.year, date.month + amount, Math.min(date.day, lastDay)));
};

// Six Sunday-first weeks keep the calendar height stable between months. Dates outside the
// supported range are null.
export const getCalendarWeeks = (year: number, month: number): (string | null)[][] => {
  const offset = createUtcDate(year, month, 1).getUTCDay();
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = createUtcDate(year, month, 1 - offset + week * 7 + weekday);
      const dateYear = date.getUTCFullYear();
      return dateYear < 1 || dateYear > 9999 ? null : formatUtcDate(date);
    }),
  );
};

export const getCalendarYears = (year: number): number[] => {
  const start = Math.floor((year - 1) / YEARS_PER_PAGE) * YEARS_PER_PAGE + 1;
  return Array.from({ length: YEARS_PER_PAGE }, (_, index) => start + index).filter(
    (option) => option <= 9999,
  );
};

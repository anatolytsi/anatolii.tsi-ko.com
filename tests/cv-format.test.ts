import { describe, expect, it } from 'vitest';
import {
  dateRange, duration, monthYear, monthsInclusive, skillRows, stackItems, yearRange,
} from '@/lib/cv-format';

// Midnight on the 1st in Berlin is still the previous month in UTC.
const berlinMidnight = (y: number, m: number) => Date.UTC(y, m - 1, 1) - 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 8);

describe('dates', () => {
  it('formats month and year in Europe/Berlin', () => {
    expect(monthYear(berlinMidnight(2020, 3))).toBe('Mar 2020');
    expect(monthYear(Date.UTC(2023, 10, 30, 12))).toBe('Nov 2023');
  });
  it('formats ranges, with Present for an open end', () => {
    expect(dateRange(Date.UTC(2020, 2, 2), Date.UTC(2023, 10, 30))).toBe('Mar 2020 – Nov 2023');
    expect(dateRange(Date.UTC(2023, 11, 1), 0)).toBe('Dec 2023 – Present');
  });
  it('shows years only for projects', () => {
    expect(yearRange(Date.UTC(2019, 5, 1), Date.UTC(2019, 6, 1))).toBe('2019');
    expect(yearRange(Date.UTC(2019, 5, 1), Date.UTC(2022, 0, 1))).toBe('2019 – 2022');
    expect(yearRange(Date.UTC(2023, 4, 1), undefined)).toBe('2023 – Present');
  });
  it('counts months inclusively', () => {
    expect(monthsInclusive(Date.UTC(2020, 2, 2), Date.UTC(2023, 10, 30), now)).toBe(45);
    expect(monthsInclusive(Date.UTC(2026, 11, 1), 0, now)).toBe(1);
  });
  it('writes durations with no-break spaces', () => {
    expect(duration(Date.UTC(2020, 2, 2), Date.UTC(2023, 10, 30), now)).toBe('3 yrs 9 mo');
    expect(duration(Date.UTC(2020, 0, 1), Date.UTC(2020, 11, 1), now)).toBe('1 yr');
    expect(duration(Date.UTC(2026, 6, 1), 0, now)).toBe('6 mo');
  });
});

describe('stackItems', () => {
  it('splits on slashes and drops blanks', () => {
    expect(stackItems(' C / RTOS /  / CAN ')).toEqual(['C', 'RTOS', 'CAN']);
    expect(stackItems(undefined)).toEqual([]);
  });
});

describe('skillRows', () => {
  it('parses one "**Label** items" paragraph per row', () => {
    expect(skillRows('**Programming** C, Python\n\n**Languages**: English C1,\nGerman B2')).toEqual([
      { label: 'Programming', items: 'C, Python' },
      { label: 'Languages', items: 'English C1, German B2' },
    ]);
  });
  it('returns null for any other shape', () => {
    expect(skillRows('**Programming** C\n\nJust text')).toBeNull();
    expect(skillRows('')).toBeNull();
  });
});

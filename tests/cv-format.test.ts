import { describe, expect, it } from 'vitest';
import {
  dateRange, duration, groupCertifications, limitBullets, monthYear, monthsInclusive, skillRows, stackItems, yearRange,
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

describe('groupCertifications', () => {
  const cert = (title: string, issuer: string, y: number) => ({ title, issuer, date: Date.UTC(y, 5, 1) });
  it('folds an issuer with 4 or more certificates into a group, newest first', () => {
    const list = [cert('a', 'Coursera', 2023), ...[2020, 2022, 2021, 2020].map((y, i) => cert(`gb${i}`, 'GB', y)),
      cert('b', 'Udemy', 2024)];
    const { rows, groups } = groupCertifications(list);
    expect(rows.map((c) => c.title)).toEqual(['b', 'a']);
    expect(groups).toHaveLength(1);
    expect(groups[0].issuer).toBe('GB');
    expect(groups[0].years).toBe('2020 – 2022');
    expect(groups[0].items.map((c) => c.title)).toEqual(['gb1', 'gb2', 'gb0', 'gb3']);
  });
  it('groups issuers that differ only by surrounding whitespace', () => {
    const list = [cert('a', 'GeekBrains\n', 2020), cert('b', 'GeekBrains', 2020), cert('c', 'GeekBrains', 2021),
      cert('d', 'GeekBrains', 2022)];
    const { rows, groups } = groupCertifications(list);
    expect(rows).toEqual([]);
    expect(groups).toHaveLength(1);
    expect(groups[0].issuer).toBe('GeekBrains');
    expect(groups[0].items).toHaveLength(4);
  });
  it('keeps small issuers as rows', () => {
    const { rows, groups } = groupCertifications([cert('a', 'X', 2020), cert('b', 'X', 2021)]);
    expect(groups).toEqual([]);
    expect(rows.map((c) => c.title)).toEqual(['b', 'a']);
  });
});

describe('limitBullets', () => {
  it('keeps the first n top-level items with their continuation lines', () => {
    const md = '- one\n  more one\n- two\n  - nested\n- three\n  more three';
    expect(limitBullets(md, 2)).toBe('- one\n  more one\n- two\n  - nested');
    expect(limitBullets(md, 1)).toBe('- one\n  more one');
  });
  it('keeps text outside the list and resumes after a paragraph', () => {
    const md = 'Intro line\n\n1. a\n2. b\n\nClosing paragraph';
    expect(limitBullets(md, 1)).toBe('Intro line\n\n1. a\n\nClosing paragraph');
  });
  it('leaves text without a list, or with few items, unchanged', () => {
    expect(limitBullets('Plain text', 1)).toBe('Plain text');
    expect(limitBullets('* a\n* b', 5)).toBe('* a\n* b');
  });
  it('ignores thematic breaks, code fences and ends the list at a heading', () => {
    expect(limitBullets('Intro\n\n* * *\n\n- a\n- b', 1)).toBe('Intro\n\n* * *\n\n- a');
    expect(limitBullets('- a\n- b\n\n```\n- x\n```', 1)).toBe('- a\n\n```\n- x\n```');
    expect(limitBullets('- a\n- b\n### Head\ntext', 1)).toBe('- a\n### Head\ntext');
  });
});

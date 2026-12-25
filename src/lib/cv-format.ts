/**
 * Text formatting for the v7 CV (reviews/ui-design.md §3): dates, durations, the Skills ledger and the
 * certificate grouping. Pure functions, so the server and the browser render the same text.
 */

/** Dates are stored as UTC timestamps of a local (German) date: format them in Europe/Berlin, never in the
 * server's or visitor's zone, or a 1st-of-month 00:00 date shows the previous month. */
const TIME_ZONE = 'Europe/Berlin';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const NBSP = ' ';
/** "·" separator: a no-break space before (a line never starts with the dot), a normal space after. */
export const SEP = `${NBSP}· `;

const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric' });

export const yearMonth = (timestamp: number): { year: number; month: number } => {
  const fields = parts.formatToParts(new Date(timestamp));
  const get = (type: string) => Number(fields.find((part) => part.type === type)?.value);
  return { year: get('year'), month: get('month') };
};

/** "Mar 2020" */
export const monthYear = (timestamp: number): string => {
  const { year, month } = yearMonth(timestamp);
  return `${MONTHS[month - 1]} ${year}`;
};

/** A stored end date of 0 (or none) means "ongoing". */
const isOngoing = (end?: number) => !end;

/** "Mar 2020 – Nov 2023", "Mar 2020 – Present" */
export const dateRange = (start: number, end?: number): string =>
  `${monthYear(start)} – ${isOngoing(end) ? 'Present' : monthYear(end!)}`;

/** Projects show years only: "2019", "2019 – 2022", "2023 – Present". */
/** Sort order for dated entries: newest first, ongoing ones (no end date) on top by start date. */
export const newestFirst = (a: { startDate?: number; endDate?: number }, b: { startDate?: number; endDate?: number }): number =>
  (b.endDate || Infinity) - (a.endDate || Infinity) || (b.startDate ?? 0) - (a.startDate ?? 0);

export const yearRange = (start: number, end?: number): string => {
  const from = yearMonth(start).year;
  if (isOngoing(end)) return `${from} – Present`;
  const to = yearMonth(end!).year;
  return from === to ? String(from) : `${from} – ${to}`;
};

const hourInBerlin = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: 'numeric', hourCycle: 'h23' });

/** The stored form of a month the admin enters: midnight on the 1st in Europe/Berlin, like the existing records. */
export const monthStart = (year: number, month: number): number => {
  const utc = Date.UTC(year, month - 1, 1);
  const hour = Number(hourInBerlin.formatToParts(new Date(utc)).find((part) => part.type === 'hour')?.value ?? 0);
  return utc - hour * 3_600_000;
};

/**
 * A month typed by the admin: "Mar 2020", "march 2020", "2020-03", "03/2020", "3.2020". Null when it is not one
 * (or outside 1900–2100).
 */
export const parseMonth = (text: string): { year: number; month: number } | null => {
  const value = text.trim().toLowerCase();
  let year: number;
  let month: number;
  let match: RegExpExecArray | null;
  if ((match = /^([a-z]{3,9})\.?\s+(\d{4})$/.exec(value))) {
    month = MONTHS.findIndex((name) => match![1].startsWith(name.toLowerCase())) + 1;
    if (!month || !'january february march april may june july august september october november december'
      .split(' ')[month - 1].startsWith(match[1])) return null;
    year = Number(match[2]);
  } else if ((match = /^(\d{4})-(\d{1,2})$/.exec(value))) {
    year = Number(match[1]);
    month = Number(match[2]);
  } else if ((match = /^(\d{1,2})\s*[/.]\s*(\d{4})$/.exec(value))) {
    month = Number(match[1]);
    year = Number(match[2]);
  } else {
    return null;
  }
  if (month < 1 || month > 12 || year < 1900 || year > 2100) return null;
  return { year, month };
};

/** Months counted inclusively: Mar 2020 – Nov 2023 is 45 months. */
export const monthsInclusive = (start: number, end: number | undefined, now: number): number => {
  const a = yearMonth(start);
  const b = yearMonth(isOngoing(end) ? now : end!);
  return Math.max(1, (b.year - a.year) * 12 + b.month - a.month + 1);
};

/** "3 yrs 9 mo", "1 yr", "5 mo" (no-break space inside). */
export const duration = (start: number, end: number | undefined, now: number): string => {
  const total = monthsInclusive(start, end, now);
  const years = Math.floor(total / 12);
  const months = total % 12;
  const out: string[] = [];
  if (years) out.push(`${years}${NBSP}${years > 1 ? 'yrs' : 'yr'}`);
  if (months) out.push(`${months}${NBSP}mo`);
  return out.join(NBSP);
};

/** "C / RTOS / CAN" -> ["C", "RTOS", "CAN"] */
export const stackItems = (stack?: string): string[] =>
  (stack ?? '').split('/').map((item) => item.trim()).filter(Boolean);

export type SkillRow = { label: string; items: string };

/**
 * The Skills record is Markdown with one paragraph per group: "**Label** items". Returns the ledger rows, or
 * null when any paragraph has another shape (the caller then renders the Markdown as it is).
 */
export const skillRows = (markdown: string): SkillRow[] | null => {
  const paragraphs = markdown.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (!paragraphs.length) return null;
  const rows: SkillRow[] = [];
  for (const paragraph of paragraphs) {
    const match = /^\*\*([^*\n]+)\*\*:?\s+([\s\S]+)$/.exec(paragraph);
    if (!match) return null;
    rows.push({ label: match[1].trim().replace(/:$/, ''), items: match[2].replace(/\s*\n\s*/g, ' ').trim() });
  }
  return rows;
};

/** Issuers with this many certificates or more fold into one expandable row. */
export const CERT_GROUP_MIN = 4;

export type CertGroup<T> = { issuer: string; items: T[]; years: string };

/** Newest first; certificates of one prolific issuer (e.g. a course platform) fold into a group, listed last. */
export const groupCertifications = <T extends { date: number; issuer?: string }>(
  certificates: T[],
  min = CERT_GROUP_MIN,
): { rows: T[]; groups: CertGroup<T>[] } => {
  const sorted = [...certificates].sort((a, b) => b.date - a.date);
  // Stored issuers may carry stray whitespace, which must not split a group.
  const issuerOf = (c: T) => c.issuer?.trim() ?? '';
  const counts = new Map<string, number>();
  for (const c of sorted) if (issuerOf(c)) counts.set(issuerOf(c), (counts.get(issuerOf(c)) ?? 0) + 1);
  const grouped = new Set([...counts].filter(([, n]) => n >= min).map(([issuer]) => issuer));
  const groups = [...grouped].map((issuer) => {
    const items = sorted.filter((c) => issuerOf(c) === issuer);
    const first = yearMonth(items[items.length - 1].date).year;
    const last = yearMonth(items[0].date).year;
    return { issuer, items, years: first === last ? String(first) : `${first} – ${last}` };
  });
  return { rows: sorted.filter((c) => !grouped.has(issuerOf(c))), groups };
};

const BULLET = /^[-*+]\s|^\d+[.)]\s/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/; // "* * *" is a thematic break, not a list item
const FENCE = /^\s*(```|~~~)/;

/**
 * Keeps the first `max` top-level list items of a Markdown text and drops the rest (with their continuation
 * lines). Text outside lists stays. Top-level items start at column 0. The one-page CV uses it to trim older entries.
 */
export const limitBullets = (markdown: string, max: number): string => {
  let count = 0;
  let skipping = false;
  let previousBlank = true;
  let inFence = false;
  const kept: string[] = [];
  for (const line of markdown.split('\n')) {
    const blank = !line.trim();
    if (inFence) {
      if (FENCE.test(line)) inFence = false;
    } else if (BULLET.test(line) && !RULE.test(line)) {
      count += 1;
      skipping = count > max;
    } else if (/^#{1,6}\s/.test(line) || (!blank && previousBlank && !/^\s/.test(line))) {
      skipping = false; // a heading, or a new paragraph after a blank line, ends the list
      if (FENCE.test(line)) inFence = true;
    } else if (FENCE.test(line)) {
      inFence = true;
    }
    if (!skipping || blank) kept.push(line);
    previousBlank = blank;
  }
  return kept.join('\n').trimEnd();
};

const IMAGE = /!\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g;

/**
 * The portfolio's figure: takes the first Markdown image out of a write-up (outside code fences) and returns it with
 * the remaining text. Later images stay in the text. The caller still checks `src`.
 */
export const splitFigure = (markdown: string): { figure: { src: string; alt: string } | null; text: string } => {
  const lines = markdown.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    if (FENCE.test(lines[i])) { inFence = !inFence; continue; }
    if (inFence) continue;
    // The first image that is not inside inline code (an odd number of backticks before it).
    const match = [...lines[i].matchAll(IMAGE)].find((m) => lines[i].slice(0, m.index).split('`').length % 2 === 1);
    if (!match) continue;
    const rest = (lines[i].slice(0, match.index) + lines[i].slice(match.index + match[0].length)).trimEnd();
    const text = [...lines.slice(0, i), ...(rest.trim() ? [rest] : []), ...lines.slice(i + 1)].join('\n').trim();
    return { figure: { src: match[2], alt: match[1].trim() }, text };
  }
  return { figure: null, text: markdown.trim() };
};

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** "One project", "Three projects", "12 projects". */
export const countProjects = (n: number): string =>
  `${COUNT_WORDS[n] ?? n} project${n === 1 ? '' : 's'}`;

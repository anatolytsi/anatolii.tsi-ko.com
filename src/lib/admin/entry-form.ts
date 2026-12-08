/**
 * The admin's entry forms (reviews/v7/e4 mockup, "Admin editing"): which fields each CV collection edits, how a
 * record becomes form values and back, and the checks that run on Done. Pure, so the server's own validation
 * (src/lib/record-validation.ts) runs here too and a save never meets a 400 the form could have explained.
 */
import { monthStart, monthYear, parseMonth, yearMonth } from '@/lib/cv-format';
import { validateRecord } from '@/lib/record-validation';

export type FieldKind = 'text' | 'url' | 'month' | 'end' | 'textarea' | 'websites';
export type FieldSpec = { key: string; label: string; kind: FieldKind; hint?: string; required?: boolean; wide?: boolean };
export type Website = { name: string; link: string };
export type FormValues = Record<string, string | boolean | Website[]>;
export type FormErrors = Record<string, string>;
type Rec = Record<string, unknown>;

const STACK: FieldSpec = { key: 'stack', label: 'Stack', kind: 'text', hint: 'separated by /, shown as A / B / C', wide: true };
const DESCRIPTION: FieldSpec = {
  key: 'description', label: 'Description', kind: 'textarea', hint: 'Markdown: one bullet per line, starting with "- "', wide: true,
};
const START: FieldSpec = { key: 'startDate', label: 'Start', kind: 'month', hint: 'e.g. Mar 2020', required: true };
const END: FieldSpec = { key: 'endDate', label: 'End', kind: 'end' };
const LINK = (key: string, label = 'Link'): FieldSpec => ({ key, label, kind: 'url', hint: 'https only' });

export const ENTRY_FORMS: Record<string, FieldSpec[]> = {
  jobExperience: [
    { key: 'title', label: 'Title', kind: 'text', required: true },
    { key: 'place', label: 'Organisation', kind: 'text' },
    START, END,
    { key: 'placeLocation', label: 'City', kind: 'text' },
    LINK('placeLink'),
    { key: 'workType', label: 'Work type', kind: 'text', hint: 'e.g. Part-time; shown after the title' },
    STACK, DESCRIPTION,
  ],
  internships: [
    { key: 'title', label: 'Title', kind: 'text', required: true },
    { key: 'place', label: 'Organisation', kind: 'text' },
    START, END,
    { key: 'placeLocation', label: 'City', kind: 'text' },
    LINK('placeLink'),
    STACK, DESCRIPTION,
  ],
  education: [
    { key: 'title', label: 'Degree', kind: 'text', required: true },
    { key: 'place', label: 'School', kind: 'text' },
    START, END,
    { key: 'placeLocation', label: 'City', kind: 'text' },
    LINK('placeLink'),
    { key: 'grade', label: 'Grade', kind: 'text' },
    { key: 'topic', label: 'Thesis', kind: 'text' },
    STACK, DESCRIPTION,
  ],
  projects: [
    { key: 'title', label: 'Title', kind: 'text', required: true, wide: true },
    START, END,
    { key: 'websites', label: 'Links', kind: 'websites', hint: 'short label and https link, e.g. GitHub', wide: true },
    STACK, DESCRIPTION,
  ],
  publications: [
    { key: 'title', label: 'Title', kind: 'text', required: true, wide: true },
    { key: 'conference', label: 'Conference or journal', kind: 'text' },
    { key: 'date', label: 'Date', kind: 'month', hint: 'e.g. Mar 2020', required: true },
    LINK('conferenceLink', 'Link'),
    LINK('titleLink', 'Paper link'),
    DESCRIPTION,
  ],
  certifications: [
    { key: 'title', label: 'Title', kind: 'text', required: true, wide: true },
    { key: 'issuer', label: 'Issuer', kind: 'text' },
    { key: 'date', label: 'Date', kind: 'month', hint: 'e.g. Mar 2020', required: true },
    LINK('credentialLink', 'Credential link'),
    { key: 'credentialId', label: 'Credential ID', kind: 'text' },
  ],
};

/** "Add experience", "Add certification": the noun for each collection. */
export const ENTRY_NOUN: Record<string, string> = {
  jobExperience: 'experience', internships: 'internship', education: 'education', projects: 'project',
  publications: 'publication', certifications: 'certification',
};

/** A new entry: visible (Save is the explicit step), dates empty. */
export const newRecord = (collection: string): Rec => ({
  isVisible: true,
  title: '',
  ...(collection === 'publications' || collection === 'certifications' ? { date: 0 } : { startDate: 0, endDate: 0 }),
});

const str = (value: unknown) => (typeof value === 'string' ? value : '');
const isNew = (record: Rec) => !record.startDate && !record.date && !record.title;

export const toForm = (collection: string, record: Rec): FormValues => {
  const values: FormValues = {};
  for (const field of ENTRY_FORMS[collection] ?? []) {
    const value = record[field.key];
    if (field.kind === 'month') values[field.key] = typeof value === 'number' && value ? monthYear(value) : '';
    else if (field.kind === 'end') {
      values.endDate = typeof value === 'number' && value ? monthYear(value) : '';
      // An entry without an end date is ongoing; a brand-new one starts with nothing ticked.
      values.present = !isNew(record) && !(typeof value === 'number' && value);
    } else if (field.kind === 'websites') {
      values.websites = Array.isArray(value)
        ? value.map((w) => ({ name: str((w as Rec)?.name), link: str((w as Rec)?.link) }))
        : [];
    } else if (field.key === 'grade') values.grade = str(record.grade) || str(record.grades);
    else values[field.key] = str(value);
  }
  return values;
};

/** "example.com/x" → "https://example.com/x"; "" stays ""; anything else that is not http(s) is null. */
export const normalizeLink = (input: string): string | null => {
  const value = input.trim();
  if (!value) return '';
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname.includes('.')) return null;
    return candidate;
  } catch {
    return null;
  }
};

const LINK_ERROR = 'Enter a web address, e.g. https://example.com';
const MONTH_ERROR = 'Enter a month, e.g. Mar 2020';

/** The stored timestamp for a typed month: the old one when the month did not change (no rewrite, no drift). */
const monthValue = (text: string, old: unknown): number | null => {
  const parsed = parseMonth(text);
  if (!parsed) return null;
  if (typeof old === 'number' && old) {
    const before = yearMonth(old);
    if (before.year === parsed.year && before.month === parsed.month) return old;
  }
  return monthStart(parsed.year, parsed.month);
};

const monthIndex = (timestamp: number) => {
  const { year, month } = yearMonth(timestamp);
  return year * 12 + month;
};

/**
 * Form values → the record to keep in the draft, or the errors to show (keyed by field; `form` for the whole
 * entry). Fields the form does not show keep their stored values; a cleared field is stored as "" (the API
 * `$set`s, so a dropped key would keep its old value).
 */
export const fromForm = (collection: string, record: Rec, values: FormValues): { record?: Rec; errors: FormErrors } => {
  const next: Rec = { ...record };
  const errors: FormErrors = {};
  // An empty field the record never had stays absent, so opening and closing a form changes nothing.
  const keep = (key: string, value: string) => {
    if (value || record[key] !== undefined) next[key] = value;
  };
  for (const field of ENTRY_FORMS[collection] ?? []) {
    const raw = values[field.key];
    if (field.kind === 'month') {
      const text = str(raw);
      if (!text.trim()) {
        if (field.required) errors[field.key] = MONTH_ERROR;
        else next[field.key] = 0;
        continue;
      }
      const value = monthValue(text, record[field.key]);
      if (value === null) errors[field.key] = MONTH_ERROR;
      else next[field.key] = value;
    } else if (field.kind === 'end') {
      if (values.present === true) { next.endDate = 0; continue; }
      const text = str(raw);
      if (!text.trim()) { errors.endDate = 'Enter the end month or tick Present'; continue; }
      const value = monthValue(text, record.endDate);
      if (value === null) errors.endDate = MONTH_ERROR;
      else next.endDate = value;
    } else if (field.kind === 'url') {
      const link = normalizeLink(str(raw));
      if (link === null) errors[field.key] = LINK_ERROR;
      else keep(field.key, link);
    } else if (field.kind === 'websites') {
      const rows = (Array.isArray(raw) ? raw : []).map((w) => ({ name: w.name.trim(), link: w.link.trim() }))
        .filter((w) => w.name || w.link);
      const websites: Website[] = [];
      rows.forEach((w, i) => {
        const link = normalizeLink(w.link);
        if (!w.name || !w.link) errors[`websites.${i}`] = 'Give each link a label and an address';
        else if (link === null) errors[`websites.${i}`] = LINK_ERROR;
        else websites.push({ name: w.name, link });
      });
      if (websites.length || record.websites !== undefined) next.websites = websites;
    } else {
      const text = field.kind === 'textarea' ? str(raw).replace(/\s+$/, '') : str(raw).trim();
      if (field.required && !text) { errors[field.key] = `Enter the ${field.label.toLowerCase()}`; continue; }
      keep(field.key, text);
      // Old education records keep the grade in `grades`: move it, so the sheet shows one value.
      if (field.key === 'grade' && typeof record.grades === 'string' && record.grades) next.grades = '';
    }
  }
  const start = typeof next.startDate === 'number' ? next.startDate : 0;
  const end = typeof next.endDate === 'number' ? next.endDate : 0;
  if (!errors.startDate && !errors.endDate && start && end && monthIndex(end) < monthIndex(start)) {
    errors.endDate = 'The end is before the start';
  }
  if (Object.keys(errors).length) return { errors };
  // Same month for start and end: the server wants end >= start, the month view cannot tell; keep the end later.
  if (start && end && end < start) next.endDate = start;
  const { _id, ...rest } = next;
  if (!validateRecord(collection, rest)) {
    return { errors: { form: "This entry can't be saved: a field is too long or has characters that are not allowed." } };
  }
  return { record: next, errors };
};

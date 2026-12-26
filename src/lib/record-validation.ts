import { HOME_ICON_KEYS } from '@/content/home';
import { isRev } from '@/lib/revision';

type Rule = 'string' | 'boolean' | 'number' | 'date' | 'url' | 'websites' | 'image' | 'icon';

type RecordSchema = {
  fields: Record<string, Rule>;
  required: string[];
};

const experience: Record<string, Rule> = {
  title: 'string', titleAdd: 'string', titleLink: 'url', isVisible: 'boolean',
  place: 'string', placeLink: 'url', placeLocation: 'string', date: 'date',
  startDate: 'date', endDate: 'date', description: 'string', topic: 'string',
  grades: 'string', grade: 'string', issuer: 'string', issuerLink: 'url',
  credentialId: 'string', credentialLink: 'url', conference: 'string',
  conferenceLink: 'url', workType: 'string', websites: 'websites',
  // "C / RTOS / CAN": the v7 stack line under the title (jobs, projects).
  stack: 'string',
  // false: left out of the one-page PDF only. Missing counts as true.
  onePage: 'boolean',
};

const schemas: Record<string, RecordSchema> = {
  jobExperience: { fields: experience, required: ['title', 'isVisible', 'startDate', 'endDate'] },
  education: { fields: experience, required: ['title', 'isVisible', 'startDate', 'endDate'] },
  internships: { fields: experience, required: ['title', 'isVisible', 'startDate', 'endDate'] },
  projects: { fields: experience, required: ['title', 'isVisible', 'startDate', 'endDate'] },
  certifications: { fields: { ...experience, id: 'number' }, required: ['title', 'isVisible', 'date'] },
  publications: { fields: { ...experience, id: 'number' }, required: ['title', 'isVisible', 'date'] },
  languages: { fields: { title: 'string', order: 'number', level: 'string', isVisible: 'boolean' }, required: ['title', 'order', 'isVisible'] },
  hobbies: { fields: { title: 'string', order: 'number', isVisible: 'boolean' }, required: ['title', 'order', 'isVisible'] },
  resumeSections: { fields: { name: 'string', order: 'number', isVisible: 'boolean', onePage: 'boolean' }, required: ['name', 'order', 'isVisible'] },
  skills: { fields: { description: 'string' }, required: ['description'] },
  personalInfo: {
    fields: {
      fullName: 'string', birthday: 'string', photoSrc: 'string', address: 'string', phone: 'string', email: 'string',
      summary: 'string', websites: 'websites',
      // The v7 title line: "<title> · <titleAt>", e.g. "Software Engineer · Company".
      title: 'string', titleAt: 'string',
    },
    // No birthday in the v7 CV: optional, and "" when the stored one is unreadable (the loader blanks it).
    required: ['fullName', 'address', 'phone', 'email', 'summary'],
  },
  expPortfolios: { fields: { experience: 'string', description: 'string' }, required: ['experience', 'description'] },
  // The home page (src/lib/home-content.ts): one record of texts, and the cards of its list.
  homeContent: {
    fields: { headline: 'string', intro: 'string', techLine: 'string', alsoLine: 'string', beyondWork: 'string', contactLine: 'string', beyondPhoto: 'image' },
    required: [],
  },
  homeCards: {
    fields: {
      title: 'string', place: 'string', text: 'string', icon: 'icon', linkLabel: 'string', link: 'url', photoSrc: 'image',
      order: 'number', isVisible: 'boolean',
    },
    required: ['title'],
  },
};

const MAX_TEXT_LENGTH = 20_000;
const MIN_DATE = Date.UTC(1800, 0, 1);
const MAX_DATE = Date.UTC(2200, 0, 1);
const SECTION_NAMES = new Set(['jobExperience', 'education', 'internships', 'skills', 'languages', 'certifications', 'projects', 'publications', 'hobbies']);
const WEBSITE_NAMES = new Set(['GitHub', 'Website', 'LinkedIn']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

const isAllowedUrl = (value: string) => {
  if (value === '') return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

// A stored image address: a site path or http(s). The editor's blob: preview must never be saved.
const isImageAddress = (value: string) => /^(\/(?!\/)|https?:\/\/|$)/.test(value);

const validateValue = (key: string, value: unknown, rule: Rule): boolean => {
  if (rule === 'string') return typeof value === 'string' && value.length <= MAX_TEXT_LENGTH && !value.includes('\0');
  if (rule === 'boolean') return typeof value === 'boolean';
  if (rule === 'number') return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000;
  if (rule === 'date') return typeof value === 'number' && Number.isSafeInteger(value) && (value === 0 || (value >= MIN_DATE && value <= MAX_DATE));
  if (rule === 'image') return validateValue(key, value, 'string') && isImageAddress(value as string);
  if (rule === 'icon') return (HOME_ICON_KEYS as readonly unknown[]).includes(value);
  if (rule === 'url') return typeof value === 'string' && value.length <= 2048 && isAllowedUrl(value);
  if (rule === 'websites') {
    if (Array.isArray(value)) {
      return value.length <= 20 && value.every((website) => isPlainObject(website) &&
        Object.keys(website).every((key) => ['name', 'link'].includes(key)) &&
        typeof website.name === 'string' && website.name.length <= 100 &&
        typeof website.link === 'string' && website.link.length <= 2048 && isAllowedUrl(website.link));
    }
    if (!isPlainObject(value)) return false;
    return Object.entries(value).every(([name, url]) => WEBSITE_NAMES.has(name) && typeof url === 'string' && url.length <= 2048 && isAllowedUrl(url));
  }
  return false;
};

/** Validate and copy an API document without Mongo operators or caller-controlled metadata. */
export const validateRecord = (collection: string, input: unknown): Record<string, unknown> | null => {
  const schema = schemas[collection];
  if (!schema || !isPlainObject(input)) return null;

  const keys = Object.keys(input);
  // `_id` and `_rev` are the record's identity and revision, not content: ignored here, handled by the API.
  if (keys.some((key) => key !== '_id' && key !== '_rev' && (!Object.prototype.hasOwnProperty.call(schema.fields, key) || key.startsWith('$') || key.includes('.')))) return null;
  if (!schema.required.every((key) => Object.prototype.hasOwnProperty.call(input, key))) return null;
  if (collection === 'resumeSections' && !SECTION_NAMES.has(String(input.name))) return null;
  if (collection === 'expPortfolios' && (typeof input.experience !== 'string' || !/^[a-f\d]{24}$/i.test(input.experience))) return null;
  if (collection === 'personalInfo' && 'birthday' in input &&
      (typeof input.birthday !== 'string' || (input.birthday !== '' && !Number.isFinite(Date.parse(input.birthday))))) return null;
  // The editor previews a new photo as a blob: URL until the upload returns; a save in between must not store it.
  if (collection === 'personalInfo' && typeof input.photoSrc === 'string' && !isImageAddress(input.photoSrc)) return null;
  if (collection === 'homeCards' && (typeof input.title !== 'string' || !input.title.trim())) return null;

  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === '_id' || key === '_rev') continue;
    if (!validateValue(key, value, schema.fields[key])) return null;
    clean[key] = value;
  }

  for (const key of ['startDate', 'endDate', 'date']) {
    if (typeof clean[key] === 'number' && clean[key] !== 0 && (clean[key] as number) < MIN_DATE) return null;
  }
  if (typeof clean.startDate === 'number' && typeof clean.endDate === 'number' && clean.endDate !== 0 && clean.endDate < clean.startDate) return null;
  return clean;
};

/** Filter and normalize persisted documents before rendering them from SSR. */
export const sanitizePersistedRecords = (collection: string, input: unknown): any[] => {
  if (!Array.isArray(input)) return [];
  const schema = schemas[collection];
  if (!schema) return [];
  const sanitized: any[] = [];
  for (const document of input) {
    if (!isPlainObject(document)) continue;
    const record: Record<string, unknown> = {};
    let invalid = false;
    for (const [key, rawValue] of Object.entries(document)) {
      if (key === '_id' || key === 'id' && !Object.prototype.hasOwnProperty.call(schema.fields, key)) continue;
      const rule = schema.fields[key];
      if (!rule) continue;

      let value = rawValue;
      if (collection === 'personalInfo' && key === 'birthday') {
        const timestamp = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN;
        if (!Number.isFinite(timestamp) || timestamp < MIN_DATE || timestamp > MAX_DATE) {
          record[key] = '';
          continue;
        }
        value = new Date(timestamp).toString();
      }
      if (collection === 'expPortfolios' && key === 'experience' && value && typeof value === 'object' && typeof (value as { toHexString?: unknown }).toHexString === 'function') {
        value = (value as { toHexString: () => string }).toHexString();
      }
      if (rule === 'url') {
        const normalized = normalizePersistedUrl(value);
        if (normalized === null) {
          if (schema.required.includes(key)) invalid = true;
          continue;
        }
        value = normalized;
      } else if (rule === 'websites') {
        const normalized = normalizePersistedWebsites(value);
        if (normalized === null) {
          if (schema.required.includes(key)) invalid = true;
          continue;
        }
        value = normalized;
      }
      if (!validateValue(key, value, rule)) {
        if (schema.required.includes(key)) invalid = true;
        continue;
      }
      record[key] = value;
    }
    if (invalid || !schema.required.every((key) => Object.prototype.hasOwnProperty.call(record, key))) continue;
    if (collection === 'resumeSections' && !SECTION_NAMES.has(String(record.name))) continue;
    if (collection === 'expPortfolios' && (typeof record.experience !== 'string' || !/^[a-f\d]{24}$/i.test(record.experience))) continue;
    if (typeof record.startDate === 'number' && typeof record.endDate === 'number' && record.endDate !== 0 && record.endDate < record.startDate) continue;
    // The editor names the revision it loaded when it saves (src/lib/revision.ts).
    const rev = isRev(document._rev) ? { _rev: document._rev } : {};
    sanitized.push({ ...record, ...rev, _id: document._id?.toString?.() || document._id });
  }
  return sanitized;
};

const normalizePersistedUrl = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length > 2048 || value.includes('\0')) return null;
  if (isAllowedUrl(value)) return value;
  if (/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#][^\s]*)?$/i.test(value)) {
    return `https://${value}`;
  }
  return null;
};

const normalizePersistedWebsites = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    if (value.length > 20) return null;
    return value.flatMap((website) => {
      if (!isPlainObject(website) || typeof website.name !== 'string' || website.name.length > 100 ||
          Object.keys(website).some((key) => !['name', 'link'].includes(key))) return [];
      const link = normalizePersistedUrl(website.link);
      return [{ name: website.name, link: link ?? '' }];
    });
  }
  if (!isPlainObject(value)) return null;
  const websites: Record<string, string> = {};
  for (const [name, rawUrl] of Object.entries(value).slice(0, 20)) {
    if (!WEBSITE_NAMES.has(name)) continue;
    const url = normalizePersistedUrl(rawUrl);
    websites[name] = url ?? '';
  }
  return websites;
};

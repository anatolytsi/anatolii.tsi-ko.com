import { describe, expect, it, vi } from 'vitest';
import { loadResumeData } from '@/lib/resume-data';

const makeDb = (records: Record<string, any[]> = {}) => {
  const finds: Record<string, any[]> = {};
  const db = {
    collection: (name: string) => {
      const chain: any = {
        findOne: async () => (name === 'personalInfo'
          ? { _id: 'p', fullName: 'A', birthday: '1990-01-01', address: 'x', phone: '123', email: 'a@b.c', summary: 's' }
          : name === 'skills' ? { _id: 's', description: 'd' } : null),
        find: vi.fn((filter: any) => {
          (finds[name] ||= []).push(filter);
          const cursor: any = {
            limit: vi.fn(() => cursor),
            maxTimeMS: vi.fn(() => cursor),
            toArray: async () => (records[name] ?? [])
              .filter((r) => !filter.isVisible || r.isVisible)
              .map((r) => ({ ...r })),
          };
          return cursor;
        }),
      };
      return chain;
    },
  };
  return { db: db as any, finds };
};

describe('loadResumeData', () => {
  it('blanks the phone and filters for the public audience', async () => {
    const { db, finds } = makeDb();
    const data = await loadResumeData(db, { audience: 'public' });
    expect(data.personalInfo.phone).toBe('');
    expect(finds.jobExperience[0]).toMatchObject({ isVisible: true });
    expect(finds.jobExperience[0].startDate).toBeDefined();
    expect(finds.hobbies[0]).toEqual({ isVisible: true });
  });

  it('keeps the phone but still applies the public filters for the owner export', async () => {
    const { db, finds } = makeDb();
    const data = await loadResumeData(db, { audience: 'public', revealContact: true });
    expect(data.personalInfo.phone).toBe('123');
    expect(data.isAdmin).toBe(false);
    expect(finds.jobExperience[0]).toMatchObject({ isVisible: true });
    expect(finds.jobExperience[0].startDate).toBeDefined();
    expect(finds.hobbies[0]).toEqual({ isVisible: true });
  });

  it('keeps the phone and skips filters for admin', async () => {
    const { db, finds } = makeDb();
    const data = await loadResumeData(db, { audience: 'admin' });
    expect(data.personalInfo.phone).toBe('123');
    expect(finds.jobExperience[0]).toEqual({});
  });
});

describe('loadResumeData singleton reads', () => {
  it('bounds personalInfo and skills reads with maxTimeMS and runs them in parallel', async () => {
    const { db } = makeDb();
    const options: Record<string, any> = {};
    let inFlight = 0;
    let maxInFlight = 0;
    const original = db.collection;
    db.collection = (name: string) => {
      const chain = original(name);
      const findOne = chain.findOne;
      chain.findOne = async (filter: unknown, opts: unknown) => {
        options[name] = opts;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return findOne(filter, opts);
      };
      return chain;
    };
    await loadResumeData(db, { audience: 'public' });
    expect(options.personalInfo).toMatchObject({ maxTimeMS: expect.any(Number) });
    expect(options.skills).toMatchObject({ maxTimeMS: expect.any(Number) });
    expect(maxInFlight).toBe(2);
  });
});

const entry = { title: 'T', isVisible: true, startDate: 1, endDate: 2, date: 1, order: 0 };
const LISTS = ['jobExperience', 'education', 'internships', 'languages', 'certifications', 'projects', 'publications', 'hobbies'] as const;
const lists = () => Object.fromEntries(LISTS.map((name) =>
  [name, [{ ...entry, credentialId: 'ID', issuerLink: 'https://example.com/', credentialLink: 'https://example.com/c' }]]));
const sections = (isVisible: boolean) => [...LISTS, 'skills'].map((name) => ({ name, order: 0, isVisible }));

describe('loadResumeData public data minimisation', () => {
  it('ships the birth date to the admin only', async () => {
    const { db } = makeDb();
    expect((await loadResumeData(db, { audience: 'public' })).personalInfo).not.toHaveProperty('birthday');
    const owner = await loadResumeData(db, { audience: 'public', revealContact: true });
    expect(owner.personalInfo.phone).toBe('123');
    expect(owner.personalInfo).not.toHaveProperty('birthday');
    expect((await loadResumeData(db, { audience: 'admin' })).personalInfo).toHaveProperty('birthday');
  });

  it('drops the records of hidden sections, and the sections themselves', async () => {
    const { db } = makeDb({ ...lists(), resumeSections: sections(false) });
    const data: any = await loadResumeData(db, { audience: 'public' });
    for (const name of LISTS) expect(data[name]).toEqual([]);
    expect(data.skills.description).toBe('');
    expect(data.resumeSections).toEqual([]);
  });

  it('shows and hides the languages with Skills, whatever their own section record says', async () => {
    const only = (name: string) => ({ ...lists(), resumeSections: [{ name, order: 0, isVisible: false }] });
    const load = async (name: string): Promise<any> => loadResumeData(makeDb(only(name)).db, { audience: 'public' });
    expect((await load('languages')).languages).toHaveLength(1);
    expect((await load('skills')).languages).toEqual([]);
  });

  it('keeps records that have no section record', async () => {
    const { db } = makeDb(lists());
    const data: any = await loadResumeData(db, { audience: 'public' });
    for (const name of LISTS) expect(data[name]).toHaveLength(1);
    expect(data.skills.description).toBe('d');
  });

  it('gives the admin hidden sections in full', async () => {
    const { db } = makeDb({ ...lists(), resumeSections: sections(false) });
    const data: any = await loadResumeData(db, { audience: 'admin' });
    for (const name of LISTS) expect(data[name]).toHaveLength(1);
    // Only experience-shaped records have these fields (the sanitizer drops them from languages and hobbies).
    expect(data.certifications[0]).toMatchObject({ credentialId: 'ID', issuerLink: 'https://example.com/' });
    expect(data.skills.description).toBe('d');
    expect(data.resumeSections).toHaveLength(LISTS.length + 1);
  });

  it('strips the fields no page renders from public records', async () => {
    const { db } = makeDb({ ...lists(), resumeSections: sections(true) });
    const data: any = await loadResumeData(db, { audience: 'public' });
    for (const name of LISTS) {
      expect(data[name][0]).not.toHaveProperty('credentialId');
      expect(data[name][0]).not.toHaveProperty('issuerLink');
    }
    expect(data.certifications[0].credentialLink).toBe('https://example.com/c');
  });

  it("keeps the owner's one-page choices on the server, except for the one-page PDF and the admin", async () => {
    const off = { ...lists(), certifications: [{ ...entry, onePage: false }], resumeSections: [{ name: 'hobbies', order: 0, isVisible: true, onePage: false }] };
    const load = async (options: object): Promise<any> => loadResumeData(makeDb(off).db, options as any);
    const visitor = await load({ audience: 'public' });
    expect(visitor.certifications).toHaveLength(1);
    expect(JSON.stringify(visitor)).not.toContain('onePage');
    for (const options of [{ audience: 'public', onePageChoices: true }, { audience: 'admin' }]) {
      const data = await load(options);
      expect([data.certifications[0].onePage, data.resumeSections[0].onePage]).toEqual([false, false]);
    }
  });
});

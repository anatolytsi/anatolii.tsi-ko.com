import { describe, expect, it, vi } from 'vitest';
import { loadResumeData } from '@/lib/resume-data';

const makeDb = () => {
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
            toArray: async () => [],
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

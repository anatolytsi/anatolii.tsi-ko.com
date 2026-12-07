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

import { describe, expect, it } from 'vitest';

import { currentRole } from '@/lib/current-role';

const NOW = 50;
const job = (title: string, startDate: number, endDate = 0, extra = {}) => ({ title, place: `${title} Inc\n`, startDate, endDate, isVisible: true, ...extra });
const role = (personalInfo: object, jobExperience: object[], isVisible = true) =>
  currentRole({ personalInfo, jobExperience, resumeSections: [{ name: 'jobExperience', order: 0, isVisible }] } as any, NOW);

describe('currentRole', () => {
  it("prefers the CV's own title line", () => {
    expect(role({ title: ' Engineer ', titleAt: 'Example' }, [job('A', 1)])).toEqual({ title: 'Engineer', at: 'Example' });
  });
  it('else takes the newest running job, also one with an end date ahead', () => {
    expect(role({ title: '' }, [job('Old', 10), job('New', 20), job('Past', 30, 40)])).toEqual({ title: 'New', at: 'New Inc' });
    expect(role({}, [job('Leaving', 10, 60)])).toEqual({ title: 'Leaving', at: 'Leaving Inc' });
  });
  it('ignores hidden, ended and future jobs, and a hidden Experience section', () => {
    expect(role({}, [job('Hidden', 10, 0, { isVisible: false }), job('Future', 99), job('Past', 1, 2)])).toBeNull();
    expect(role({}, [job('A', 1)], false)).toBeNull();
  });
});

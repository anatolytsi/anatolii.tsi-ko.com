import { describe, expect, it } from 'vitest';

import { ENTRY_FORMS, fromForm, newRecord, normalizeLink, toForm } from '@/lib/admin/entry-form';
import { monthStart, monthYear, parseMonth } from '@/lib/cv-format';
import { validateRecord } from '@/lib/record-validation';

// Stored dates are midnight on the 1st in Europe/Berlin: 2020-03-01T00:00+01:00.
const MAR_2020 = Date.UTC(2020, 1, 29, 23);
const NOV_2023 = Date.UTC(2023, 9, 31, 23);

const job = {
  _id: 'a', title: 'Engineer', isVisible: true, place: 'LION', placeLink: 'https://lion.example', placeLocation: 'Garching',
  startDate: MAR_2020, endDate: NOV_2023, stack: 'C / RTOS', description: '- Led', topic: 'kept as is',
};

describe('months', () => {
  it('parses the forms the admin types', () => {
    expect(parseMonth('Mar 2020')).toEqual({ year: 2020, month: 3 });
    expect(parseMonth('march 2020')).toEqual({ year: 2020, month: 3 });
    expect(parseMonth('2020-03')).toEqual({ year: 2020, month: 3 });
    expect(parseMonth('3/2020')).toEqual({ year: 2020, month: 3 });
    expect(parseMonth('03.2020')).toEqual({ year: 2020, month: 3 });
    for (const bad of ['', 'Mars 2020', 'ma 2020', '13/2020', '2020', 'Mar 20', '2020-00', 'Mar 1800']) expect(parseMonth(bad)).toBeNull();
  });

  it('stores Berlin midnight on the 1st, in winter and summer time', () => {
    expect(monthStart(2020, 3)).toBe(MAR_2020);
    expect(monthStart(2020, 7)).toBe(Date.UTC(2020, 5, 30, 22));
    expect(monthYear(monthStart(2020, 7))).toBe('Jul 2020');
  });
});

describe('entry form', () => {
  it('shows stored dates in Berlin time, not UTC', () => {
    expect(toForm('jobExperience', job)).toMatchObject({ startDate: 'Mar 2020', endDate: 'Nov 2023', present: false });
  });

  it('gives back the same record when nothing changed (no drifted timestamps)', () => {
    const result = fromForm('jobExperience', job, toForm('jobExperience', job));
    expect(result.record).toEqual(job);
  });

  it('keeps fields the form does not show and stores cleared ones as ""', () => {
    const values = { ...toForm('jobExperience', job), placeLink: '', stack: '' };
    const { record } = fromForm('jobExperience', job, values);
    expect(record).toMatchObject({ placeLink: '', stack: '', topic: 'kept as is' });
  });

  it('writes a changed month as Berlin midnight and "Present" as 0', () => {
    const { record } = fromForm('jobExperience', job, { ...toForm('jobExperience', job), startDate: '2019-07', present: true });
    expect(record).toMatchObject({ startDate: Date.UTC(2019, 5, 30, 22), endDate: 0 });
  });

  it('explains what blocks Done', () => {
    const { errors, record } = fromForm('jobExperience', job, {
      ...toForm('jobExperience', job), title: ' ', startDate: 'soon', placeLink: 'javascript:alert(1)',
    });
    expect(record).toBeUndefined();
    expect(errors).toEqual({
      title: 'Enter the title',
      startDate: 'Enter a month, e.g. Mar 2020',
      placeLink: 'Enter a web address, e.g. https://example.com',
    });
  });

  it('refuses an end before the start and an empty end without Present', () => {
    expect(fromForm('jobExperience', job, { ...toForm('jobExperience', job), endDate: 'Jan 2019' }).errors)
      .toEqual({ endDate: 'The end is before the start' });
    expect(fromForm('jobExperience', job, { ...toForm('jobExperience', job), endDate: '' }).errors)
      .toEqual({ endDate: 'Enter the end month or tick Present' });
  });

  it('builds a new entry that the API accepts', () => {
    const fresh = newRecord('jobExperience');
    const values = { ...toForm('jobExperience', fresh), title: 'New job', startDate: 'Jan 2024', present: true };
    expect(toForm('jobExperience', fresh).present).toBe(false);
    const { record } = fromForm('jobExperience', fresh, values);
    expect(record).toMatchObject({ title: 'New job', isVisible: true, endDate: 0 });
    expect(validateRecord('jobExperience', record)).not.toBeNull();
  });

  it('covers every field the sheet shows for certificates and publications', () => {
    expect(ENTRY_FORMS.certifications.map((f) => f.key)).toEqual(['title', 'issuer', 'date', 'credentialLink', 'credentialId']);
    const fresh = newRecord('certifications');
    const { record } = fromForm('certifications', fresh, { ...toForm('certifications', fresh), title: 'AWS', date: 'Oct 2023' });
    expect(validateRecord('certifications', record)).not.toBeNull();
    expect(fromForm('publications', newRecord('publications'), toForm('publications', newRecord('publications'))).errors)
      .toMatchObject({ title: 'Enter the title', date: 'Enter a month, e.g. Mar 2020' });
  });

  it('moves an old education grade out of `grades`', () => {
    const edu = { _id: 'e', title: 'M.Sc.', isVisible: true, startDate: MAR_2020, endDate: NOV_2023, grades: '1.3' };
    expect(toForm('education', edu).grade).toBe('1.3');
    expect(fromForm('education', edu, toForm('education', edu)).record).toMatchObject({ grade: '1.3', grades: '' });
  });

  it('checks project links row by row', () => {
    const project = { _id: 'p', title: 'Pod', isVisible: true, startDate: MAR_2020, endDate: 0, websites: [{ name: 'GitHub', link: 'https://github.com/x' }] };
    const values = toForm('projects', project);
    expect(values.websites).toEqual([{ name: 'GitHub', link: 'https://github.com/x' }]);
    const added = { ...values, websites: [...(values.websites as any[]), { name: 'Demo', link: 'demo.example.com' }, { name: '', link: '' }] };
    expect(fromForm('projects', project, added).record?.websites)
      .toEqual([{ name: 'GitHub', link: 'https://github.com/x' }, { name: 'Demo', link: 'https://demo.example.com' }]);
    expect(fromForm('projects', project, { ...values, websites: [{ name: 'X', link: '' }] }).errors)
      .toEqual({ 'websites.0': 'Give each link a label and an address' });
  });

  it('normalizes links like the stored-data cleaner', () => {
    expect(normalizeLink('example.com/a')).toBe('https://example.com/a');
    expect(normalizeLink(' http://example.com ')).toBe('http://example.com');
    expect(normalizeLink('')).toBe('');
    expect(normalizeLink('mailto:a@b.c')).toBeNull();
    expect(normalizeLink('localhost')).toBeNull();
  });
});

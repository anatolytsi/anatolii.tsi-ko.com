import { describe, expect, it } from 'vitest';
import { sanitizePersistedRecords, validateRecord } from '@/lib/record-validation';

describe('validateRecord (smoke)', () => {
  it('rejects Mongo operator keys', () => {
    expect(validateRecord('hobbies', { title: 'x', order: 1, isVisible: true, $where: '1' })).toBeNull();
  });
  it('accepts a valid record', () => {
    expect(validateRecord('hobbies', { title: 'Chess', order: 1, isVisible: true })).toEqual({ title: 'Chess', order: 1, isVisible: true });
  });
});

describe('v7 optional fields', () => {
  const job = { title: 'Engineer', isVisible: true, startDate: Date.UTC(2020, 0, 1), endDate: 0 };
  const person = { fullName: 'A B', birthday: 'Mon Nov 24 1997', address: 'Munich', phone: '', email: 'a@b.c', summary: 's' };

  it('accepts a stack line on experience records', () => {
    expect(validateRecord('jobExperience', { ...job, stack: 'C / RTOS / CAN' })).toMatchObject({ stack: 'C / RTOS / CAN' });
    expect(validateRecord('projects', { ...job, stack: 'Next.js / MongoDB' })).toMatchObject({ stack: 'Next.js / MongoDB' });
  });
  it('rejects a non-string stack', () => {
    expect(validateRecord('jobExperience', { ...job, stack: ['C'] })).toBeNull();
  });
  it('accepts a title line on personal info', () => {
    expect(validateRecord('personalInfo', { ...person, title: 'Engineer', titleAt: 'Company' }))
      .toMatchObject({ title: 'Engineer', titleAt: 'Company' });
  });
  it('keeps the title line when loading persisted records', () => {
    expect(sanitizePersistedRecords('personalInfo', [{ ...person, title: 'Engineer', titleAt: 'Company' }])[0])
      .toMatchObject({ title: 'Engineer', titleAt: 'Company' });
    expect(sanitizePersistedRecords('jobExperience', [{ ...job, stack: 'C / CAN' }])[0]).toMatchObject({ stack: 'C / CAN' });
  });
});

describe('personalInfo photoSrc', () => {
  const person = { fullName: 'A B', birthday: 'Mon Nov 24 1997', address: 'Munich', phone: '', email: 'a@b.c', summary: 's' };
  it('rejects a blob: preview URL and other non-path values', () => {
    expect(validateRecord('personalInfo', { ...person, photoSrc: 'blob:http://localhost/abc' })).toBeNull();
    expect(validateRecord('personalInfo', { ...person, photoSrc: 'data:image/png;base64,AA' })).toBeNull();
  });
  it('accepts an uploaded file path or none', () => {
    expect(validateRecord('personalInfo', { ...person, photoSrc: '/api/resume/file/media-1.jpeg' })).not.toBeNull();
    expect(validateRecord('personalInfo', { ...person, photoSrc: '' })).not.toBeNull();
  });
});

describe('personalInfo birthday (not shown in the v7 CV)', () => {
  const person = { fullName: 'A B', address: 'Munich', phone: '', email: 'a@b.c', summary: 's' };
  it('is optional, and "" (an unreadable stored one, blanked by the loader) does not block a save', () => {
    expect(validateRecord('personalInfo', person)).not.toBeNull();
    expect(validateRecord('personalInfo', { ...person, birthday: '' })).not.toBeNull();
  });
  it('still rejects a value that is not a date', () => {
    expect(validateRecord('personalInfo', { ...person, birthday: 'yesterday-ish' })).toBeNull();
    expect(validateRecord('personalInfo', { ...person, birthday: 5 })).toBeNull();
  });
});

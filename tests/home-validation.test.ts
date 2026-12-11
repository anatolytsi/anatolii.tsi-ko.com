import { describe, expect, it } from 'vitest';

import { apiPath } from '@/lib/admin/draft';
import { sanitizePersistedRecords, validateRecord } from '@/lib/record-validation';

const card = {
  title: 'Firmware', text: 'Boards', icon: 'microchip', linkLabel: 'Code', link: 'https://example.com',
  photoSrc: '/api/resume/file/media-1-2.jpg', order: 1, isVisible: true,
};
const texts = { intro: 'Hi', techLine: '', beyondWork: 'Photos', contactLine: 'Write', beyondPhoto: '' };

describe('home records', () => {
  it('accepts good records', () => {
    expect(validateRecord('homeCards', card)).toEqual(card);
    expect(validateRecord('homeContent', texts)).toEqual(texts);
  });

  it.each([
    ['an unknown icon', { icon: 'rocket' }],
    ['a javascript: link', { link: 'javascript:alert(1)' }],
    ['a blob: photo', { photoSrc: 'blob:http://x/1' }],
    ['a data: photo', { photoSrc: 'data:image/png;base64,AA' }],
    ['an unknown field', { extra: 'x' }],
    ['an operator key', { $where: '1' }],
    ['a blank title', { title: '  ' }],
  ])('rejects a card with %s', (_, patch) => {
    expect(validateRecord('homeCards', { ...card, ...patch })).toBeNull();
  });

  it('rejects a blob: photo and an unknown field in the texts', () => {
    expect(validateRecord('homeContent', { ...texts, beyondPhoto: 'blob:http://x/1' })).toBeNull();
    expect(validateRecord('homeContent', { ...texts, extra: 'x' })).toBeNull();
  });

  it('drops bad stored values and keeps the revision', () => {
    const _rev = 'a'.repeat(24);
    const [stored] = sanitizePersistedRecords('homeCards', [
      { ...card, icon: 'rocket', link: 'javascript:alert(1)', photoSrc: 'blob:x', _id: 'id', _rev },
    ]);
    expect(stored).toEqual({ title: 'Firmware', text: 'Boards', linkLabel: 'Code', order: 1, isVisible: true, _id: 'id', _rev });
  });

  it('sends home records to /api/home', () => {
    expect(apiPath('homeContent')).toBe('/api/home/homeContent');
    expect(apiPath('homeCards')).toBe('/api/home/homeCards');
    expect(apiPath('expPortfolios')).toBe('/api/portfolio/expPortfolios');
    expect(apiPath('skills')).toBe('/api/resume/skills');
  });
});

import { describe, expect, it } from 'vitest';

import { toForm } from '@/lib/admin/entry-form';
import { leavePrompt, sameValues } from '@/lib/admin/form-state';

const project = {
  _id: 'p', title: 'Pod', isVisible: true, startDate: Date.UTC(2020, 1, 29, 23), endDate: 0,
  websites: [{ name: 'GitHub', link: 'https://github.com/x' }],
};

describe('open form: unsaved text', () => {
  const opened = toForm('projects', project);
  const rows = opened.websites as { name: string; link: string }[];

  it('is clean when the values equal the ones it opened with, whatever the key order', () => {
    expect(sameValues(opened, toForm('projects', project))).toBe(true);
    expect(sameValues(opened, Object.fromEntries(Object.entries(opened).reverse()))).toBe(true);
  });

  it('is dirty after typing, ticking a box or editing a nested row', () => {
    expect(sameValues(opened, { ...opened, title: 'Pod 2' })).toBe(false);
    expect(sameValues(opened, { ...opened, present: !opened.present })).toBe(false);
    expect(sameValues(opened, { ...opened, websites: [{ ...rows[0], link: 'https://github.com/y' }] })).toBe(false);
    expect(sameValues('a write-up', 'a write-up, longer')).toBe(false);
  });

  it('sees added, removed and reordered rows, and is clean again once undone', () => {
    const blank = { name: '', link: '' };
    const added = [...rows, blank];
    expect(sameValues(rows, added)).toBe(false);
    expect(sameValues(rows, [])).toBe(false);
    expect(sameValues(added, [blank, ...rows])).toBe(false);
    expect(sameValues(rows, added.slice(0, -1))).toBe(true);
  });

  it('treats a field typed into and cleared like one never there', () => {
    expect(sameValues([{ title: 'German' }], [{ title: 'German', level: '' }])).toBe(true);
    expect(sameValues([{ title: 'German' }], [{ title: 'German', level: 'C1' }])).toBe(false);
  });

  it('asks about changes first, then about the open form, else not at all', () => {
    expect(leavePrompt(1, false)).toBe('Leave without saving? 1 unsaved change will be lost.');
    expect(leavePrompt(2, true)).toBe('Leave without saving? 2 unsaved changes will be lost.');
    expect(leavePrompt(0, true)).toBe('Leave without saving? The text in the open form will be lost.');
    expect(leavePrompt(0, false)).toBeNull();
  });
});

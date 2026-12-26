import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { CvSheet, type SheetEdit } from '@/components/cv/CvSheet';
import { Icon } from '@/components/common/Icon';
import { faArrowDown, faArrowUp, faEye, faEyeSlash, faPencil, faPlusCircle, faTrash, pageOff, pageOn } from '@/components/common/icons';
import type { IResumeProps } from '@/lib/cv-types';
import { tempId, type Rec, type Records } from '@/lib/admin/draft';
import { ENTRY_NOUN, newRecord } from '@/lib/admin/entry-form';
import { monthYear } from '@/lib/cv-format';

import { EditBar, ViewBar, exportJson } from './AdminBar';
import { EntryForm, HeaderForm, HobbiesForm, SkillsForm, type Row } from './forms';
import { OnePagePreview, useOnePagePreview } from './OnePagePreview';
import { Toasts, useToasts } from './Toasts';
import { useDraftEditor } from './useDraftEditor';
import s from './Admin.module.scss';

/**
 * The admin's CV surface (reviews/v7/e4 mockup, "Admin editing"), loaded only for the admin: the bar, the toasts
 * and, while editing, the sheet with tools and inline forms. Visitors' pages never load this module.
 */

const LISTS = ['resumeSections', 'jobExperience', 'education', 'internships', 'languages', 'certifications', 'projects', 'publications', 'hobbies'] as const;

const toRecords = (data: IResumeProps): Records => ({
  ...Object.fromEntries(LISTS.map((name) => [name, ((data as any)[name] ?? []) as Rec[]])),
  personalInfo: data.personalInfo ? [data.personalInfo as unknown as Rec] : [],
  skills: data.skills ? [data.skills as unknown as Rec] : [],
});

const toProps = (records: Records, base: IResumeProps): IResumeProps => ({
  ...base,
  ...Object.fromEntries(LISTS.map((name) => [name, records[name] ?? []])),
  personalInfo: (records.personalInfo?.[0] ?? base.personalInfo) as any,
  skills: (records.skills?.[0] ?? base.skills) as any,
});

type Open =
  | { kind: 'entry'; collection: string; id: string; fresh?: Rec }
  | { kind: 'block'; block: 'header' | 'skills' | 'hobbies' };

const ONE_PAGE_NOTE = (pages: number) =>
  `The one-page PDF is ${pages} pages long. Leave some entries out of it or shorten their text.`;

const SECTION_TITLES: Record<string, string> = {
  skills: 'Skills', jobExperience: 'Experience', internships: 'Internships', education: 'Education', projects: 'Projects',
  publications: 'Publications', certifications: 'Certifications', hobbies: 'Interests',
};

export default function AdminCv({ data, now, editing, setEditing, onePagePdfPages }: {
  data: IResumeProps; now: number; editing: boolean; setEditing: (editing: boolean) => void; onePagePdfPages?: number | null;
}) {
  const { toast, show } = useToasts();
  // After the editor closes, focus returns to Edit (it would otherwise fall to the page body).
  const [returned, setReturned] = useState(false);
  // Stays open across an edit: after Save it shows the new one-page PDF.
  const [preview, setPreview] = useState(false);
  const onePage = useOnePagePreview(data, !editing);
  // The owner's own PDF has the phone line and may be the longer one: the server's count covers it once it was made.
  const pages = Math.max(onePage.preview?.pages ?? 0, onePagePdfPages ?? 0);
  const onExport = () => exportJson('resume').catch((error) =>
    show({ tone: 'alert', text: `Export failed: ${(error as Error).message}.`, action: { label: 'Dismiss', run: () => show(null) } }));
  return (
    <>
      {editing
        ? <CvEditor data={data} now={now} show={show} onClose={() => { setReturned(true); setEditing(false); }} />
        : <ViewBar focusEdit={returned} onEdit={() => { show(null); setEditing(true); }} onExport={onExport}
                   note={pages > 1 ? ONE_PAGE_NOTE(pages) : undefined}>
            <button className={`${s.btn} ${s.gh}`} type="button" aria-expanded={preview} onClick={() => setPreview(!preview)}>
              {preview ? 'Hide one-page preview' : 'Preview one-page PDF'}
            </button>
          </ViewBar>}
      {preview && !editing && <OnePagePreview {...onePage} />}
      <Toasts toast={toast} />
    </>
  );
}

function CvEditor({ data, now, show, onClose }: {
  data: IResumeProps; now: number; show: ReturnType<typeof useToasts>['show']; onClose: () => void;
}) {
  const initial = useMemo(() => toRecords(data), [data]);
  const { draft, saved, update, changes, saving, save, discard, close: closeEditor, form } = useDraftEditor({ initial, show, onClose });
  const [open, setOpenState] = useState<Open | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  // Where focus goes once the form or the confirm row closes (the Edit button, or the section's Add button).
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    // While saving the sheet is inert and cannot take focus: wait until it is editable again.
    if (open || confirming || saving || !focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [open, confirming, saving]);

  /** One form at a time: opening another commits the open one first (and stays if it has errors). */
  const openForm = (next: Open) => {
    if (form.current && !form.current.commit()) return;
    setConfirming(null);
    setOpenState(next);
  };
  const close = useCallback((focusId: string) => {
    focusNext.current = focusId;
    setOpenState(null);
  }, []);

  const list = (collection: string) => draft[collection] ?? [];
  const put = (collection: string, record: Rec) => update((d) => {
    const items = d[collection] ?? [];
    const exists = items.some((r) => r._id === record._id);
    return { ...d, [collection]: exists ? items.map((r) => (r._id === record._id ? record : r)) : [...items, record] };
  });
  const remove = (collection: string, id: string) =>
    update((d) => ({ ...d, [collection]: (d[collection] ?? []).filter((r) => String(r._id) !== id) }));

  // Sections, highest order first (as the sheet shows them); the languages section only feeds the Skills row.
  const sections = list('resumeSections')
    .filter((section) => section.name !== 'languages')
    .sort((a, b) => Number(b.order) - Number(a.order));
  const moveSection = (name: string, by: -1 | 1) => update((d) => {
    let ordered = (d.resumeSections ?? []).filter((x) => x.name !== 'languages').sort((a, b) => Number(b.order) - Number(a.order));
    const i = ordered.findIndex((x) => x.name === name);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ordered.length) return d;
    // Equal orders cannot be swapped: number them first (top = highest).
    if (new Set(ordered.map((x) => x.order)).size < ordered.length) {
      ordered = ordered.map((x, k) => ({ ...x, order: ordered.length - k }));
    }
    const a = ordered[i];
    const b = ordered[j];
    const swapped = new Map([[a.name, { ...a, order: b.order }], [b.name, { ...b, order: a.order }]]);
    const byName = new Map(ordered.map((x) => [x.name, swapped.get(x.name as string) ?? x]));
    return { ...d, resumeSections: (d.resumeSections ?? []).map((x) => byName.get(x.name) ?? x) };
  });
  const toggleSection = (name: string) => update((d) => ({
    ...d,
    resumeSections: (d.resumeSections ?? []).map((x) => (x.name === name ? { ...x, isVisible: !x.isVisible } : x)),
  }));

  /** In or out of the one-page PDF. Back in, a record that never stored the choice is as it was: no change to save. */
  const toggleOnePage = (collection: string, record: Rec) => {
    const { onePage, ...rest } = record;
    const stored = (saved[collection] ?? []).find((r) => r._id === record._id)?.onePage;
    put(collection, onePage !== false ? { ...rest, onePage: false } : stored === undefined ? rest : { ...rest, onePage: true });
  };
  const sectionOff = (name: string) => list('resumeSections').some((x) => x.name === name && x.onePage === false);

  const toolButton = (label: string, icon: typeof faPencil, onClick: () => void, extra: { id?: string; disabled?: boolean } = {}) => (
    <button className={`${s.btn} ${s.ib}`} type="button" aria-label={label} title={label} id={extra.id}
            disabled={extra.disabled} onClick={onClick}>
      <Icon icon={icon} className={s.i} />
    </button>
  );

  const entryLabel = (record: Rec) => String(record.title || 'untitled entry');

  const edit: SheetEdit = {
    entry(collection, record, view) {
      const rec = record as unknown as Rec;
      const id = String(rec._id);
      if (open?.kind === 'entry' && open.id === id) {
        return (
          <EntryForm collection={collection} record={rec} label={`Editing: ${entryLabel(rec)}`} handle={form}
                     onDone={(next) => { put(collection, next); close(`edit-${id}`); }} onCancel={() => close(`edit-${id}`)} />
        );
      }
      const hidden = rec.isVisible === false;
      const off = rec.onePage === false; // of the one-page PDF; everywhere else it still shows
      const start = typeof rec.startDate === 'number' ? rec.startDate : 0;
      const future = start > now;
      const name = entryLabel(rec);
      return (
        <div className={`${s.entry} ${hidden || future ? s.dim : ''}`}>
          <span className={s.tools}>
            {toolButton(`Edit ${name}`, faPencil, () => openForm({ kind: 'entry', collection, id }), { id: `edit-${id}` })}
            {toolButton(hidden ? `Show ${name} to visitors` : `Hide ${name} from visitors`, hidden ? faEyeSlash : faEye,
              () => put(collection, { ...rec, isVisible: hidden }))}
            {!hidden && !sectionOff(collection) && toolButton(off ? `Put ${name} in the one-page PDF` : `Leave ${name} out of the one-page PDF`, off ? pageOff : pageOn,
              () => toggleOnePage(collection, rec))}
            {toolButton(`Delete ${name}`, faTrash, () => { setConfirming(id); }, { id: `del-${id}` })}
          </span>
          {view}
          {hidden && <span className={s.etag}>Hidden from visitors</span>}
          {off && !hidden && !sectionOff(collection) && <span className={s.etag}>Not in the one-page PDF</span>}
          {future && <span className={s.etag}>Shown from {monthYear(start)}</span>}
          {confirming === id && (
            <div className={s.cf} role="group" aria-label={`Delete ${name}?`}
                 onKeyDown={(e) => { if (e.key === 'Escape') { focusNext.current = `del-${id}`; setConfirming(null); } }}>
              <span>Delete this entry? It goes when you save; Discard brings it back.</span>
              <button className={`${s.btn} ${s.danger}`} type="button"
                      onClick={() => { remove(collection, id); focusNext.current = `add-${collection}`; setConfirming(null); }}>Delete</button>
              <button className={`${s.btn} ${s.gh}`} type="button" autoFocus
                      onClick={() => { focusNext.current = `del-${id}`; setConfirming(null); }}>Keep</button>
            </div>
          )}
        </div>
      );
    },
    sectionTools(name) {
      const i = sections.findIndex((x) => x.name === name);
      const section = sections[i];
      if (!section) return null;
      const title = SECTION_TITLES[name] ?? name;
      return (
        <span className={s.tools}>
          {toolButton(`Move ${title} up`, faArrowUp, () => moveSection(name, -1), { disabled: i === 0 })}
          {toolButton(`Move ${title} down`, faArrowDown, () => moveSection(name, 1), { disabled: i === sections.length - 1 })}
          {toolButton(section.isVisible ? `Hide ${title} from visitors` : `Show ${title} to visitors`,
            section.isVisible ? faEye : faEyeSlash, () => toggleSection(name))}
          {section.isVisible === true && toolButton(
            section.onePage === false ? `Put ${title} in the one-page PDF` : `Leave ${title} out of the one-page PDF`,
            section.onePage === false ? pageOff : pageOn, () => toggleOnePage('resumeSections', section))}
        </span>
      );
    },
    sectionAdd(name) {
      const noun = ENTRY_NOUN[name];
      if (!noun) return null;
      if (open?.kind === 'entry' && open.collection === name && open.fresh) {
        const fresh = open.fresh;
        return (
          <EntryForm collection={name} record={fresh} label={`New ${noun}`} handle={form}
                     onDone={(next) => { put(name, next); close(`edit-${String(fresh._id)}`); }}
                     onCancel={() => close(`add-${name}`)} />
        );
      }
      return (
        <button className={s.add} type="button" id={`add-${name}`}
                onClick={() => openForm({ kind: 'entry', collection: name, id: '', fresh: { ...newRecord(name), _id: tempId() } })}>
          <Icon icon={faPlusCircle} className={s.i} />Add {noun}
        </button>
      );
    },
    isSectionHidden(name) {
      return list('resumeSections').some((x) => x.name === name && x.isVisible === false);
    },
    isSectionOffOnePage(name) {
      return sectionOff(name);
    },
    block(kind, view) {
      const focusId = `edit-block-${kind}`;
      if (open?.kind === 'block' && open.block === kind) {
        const done = () => close(focusId);
        if (kind === 'header') {
          return <HeaderForm record={list('personalInfo')[0] ?? {}} handle={form}
                             onDone={(next) => { put('personalInfo', next); done(); }} onCancel={done} />;
        }
        if (kind === 'skills') {
          return <SkillsForm skills={list('skills')[0] ?? {}} languages={list('languages') as Row[]} handle={form}
                             onDone={(skills, languages) => { put('skills', skills); update((d) => ({ ...d, languages })); done(); }}
                             onCancel={done} />;
        }
        return <HobbiesForm hobbies={list('hobbies') as Row[]} handle={form}
                            onDone={(hobbies) => { update((d) => ({ ...d, hobbies })); done(); }} onCancel={done} />;
      }
      const label = { header: 'Edit header', skills: 'Edit skills and languages', hobbies: 'Edit interests' }[kind];
      return (
        <div className={s.entry}>
          <span className={s.tools}>{toolButton(label, faPencil, () => openForm({ kind: 'block', block: kind }), { id: focusId })}</span>
          {view}
        </div>
      );
    },
  };

  const sheet: ReactNode = <CvSheet data={toProps(draft, data)} now={now} edit={edit} />;
  return (
    <>
      <EditBar changes={changes} saving={saving} onSave={() => void save()}
               onDiscard={() => void discard()} onClose={closeEditor} />
      <div inert={saving} className={s.still}>{sheet}</div>
    </>
  );
}

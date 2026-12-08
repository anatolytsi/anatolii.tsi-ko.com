import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '@/components/common/Icon';
import { faGraduationCap, faMicroscope, faPencil, faRulerCombined, faSuitcase, faTrash, type IconDef } from '@/components/common/icons';
import cv from '@/components/cv/Cv.module.scss';
import type { IPortfolioExperience } from '@/components/portfolio/PortfolioExperience';
import { Project } from '@/components/portfolio/PortfolioSheet';
import p from '@/components/portfolio/Portfolio.module.scss';
import { tempId, type Rec, type Records } from '@/lib/admin/draft';
import { monthYear, yearRange } from '@/lib/cv-format';

import { EditBar, ViewBar, exportJson } from './AdminBar';
import { WriteupForm } from './forms';
import { Toasts, useToasts } from './Toasts';
import { useDraftEditor } from './useDraftEditor';
import s from './Admin.module.scss';

/**
 * The admin's portfolio surface: the bar, the toasts and, while editing, every CV entry with its write-up (or an
 * offer to write one). The entries themselves (title, dates, stack, links) are edited on the CV page.
 */

const ICONS: Record<NonNullable<IPortfolioExperience['kind']>, IconDef> = {
  job: faSuitcase, education: faGraduationCap, internship: faMicroscope, project: faRulerCombined,
};

const byRecency = (items: IPortfolioExperience[]) => [...items].sort(({ experience: a }, { experience: b }) =>
  (b.endDate || Infinity) - (a.endDate || Infinity) || (b.startDate ?? 0) - (a.startDate ?? 0));

export default function AdminPortfolio({ items, now, editing, setEditing }: {
  items: IPortfolioExperience[]; now: number; editing: boolean; setEditing: (editing: boolean) => void;
}) {
  const { toast, show } = useToasts();
  const [returned, setReturned] = useState(false);
  const onExport = () => exportJson('portfolio').catch((error) =>
    show({ tone: 'alert', text: `Export failed: ${(error as Error).message}.`, action: { label: 'Dismiss', run: () => show(null) } }));
  return (
    <>
      {editing
        ? <PortfolioEditor items={items} now={now} show={show} onClose={() => { setReturned(true); setEditing(false); }} />
        : <ViewBar focusEdit={returned} onEdit={() => { show(null); setEditing(true); }} onExport={onExport}
                   note="Visitors see the entries that have a write-up." />}
      <Toasts toast={toast} />
    </>
  );
}

function PortfolioEditor({ items, now, show, onClose }: {
  items: IPortfolioExperience[]; now: number; show: ReturnType<typeof useToasts>['show']; onClose: () => void;
}) {
  const initial = useMemo<Records>(() => ({
    expPortfolios: items.filter((item) => item._id).map((item) => ({
      _id: item._id, experience: String(item.experience._id), description: item.description ?? '',
    })),
  }), [items]);
  const { draft, update, changes, saving, save, discard, close, form } = useDraftEditor({ initial, show, onClose });
  const [open, setOpen] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    if (open || confirming || saving || !focusNext.current) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [open, confirming, saving]);

  const records = draft.expPortfolios ?? [];
  const writeup = (experienceId: string) => records.find((r) => r.experience === experienceId);

  /** Stores the text: updates the write-up, creates one, or (empty and never saved) drops the draft one. */
  const setText = (experienceId: string, description: string) => update((d) => {
    const list = d.expPortfolios ?? [];
    const existing = list.find((r) => r.experience === experienceId);
    let next: Rec[];
    if (existing) {
      next = String(existing._id).startsWith('new:') && !description
        ? list.filter((r) => r !== existing)
        : list.map((r) => (r === existing ? { ...r, description } : r));
    } else {
      next = description ? [...list, { _id: tempId(), experience: experienceId, description }] : list;
    }
    return { ...d, expPortfolios: next };
  });

  const openForm = (id: string) => {
    if (form.current && !form.current.commit()) return;
    setConfirming(null);
    setOpen(id);
  };
  const closeForm = (focusId: string) => { focusNext.current = focusId; setOpen(null); };

  const tool = (label: string, icon: IconDef, onClick: () => void, id?: string) => (
    <button className={`${s.btn} ${s.ib}`} type="button" aria-label={label} title={label} id={id} onClick={onClick}>
      <Icon icon={icon} className={s.i} />
    </button>
  );

  const entry = (item: IPortfolioExperience) => {
    const exp = item.experience;
    const id = String(exp._id);
    const description = String(writeup(id)?.description ?? '');
    const title = exp.title || 'Untitled entry';
    if (open === id) {
      return (
        <div className={`${cv.s} ${p.pj}`} key={id}>
          <h2><Icon icon={ICONS[item.kind ?? 'project']} className={cv.i} /><span>{title}</span></h2>
          <WriteupForm experienceId={id} title={title} description={description} handle={form}
                       onDone={(text) => { setText(id, text); closeForm(`write-${id}`); }} onCancel={() => closeForm(`write-${id}`)} />
        </div>
      );
    }
    const hidden = exp.isVisible === false;
    const future = !!exp.startDate && exp.startDate > now;
    const has = !!description.trim();
    // Titles repeat (a job and its internship): the years tell the buttons apart.
    const named = exp.startDate ? `${title} (${yearRange(exp.startDate, exp.endDate)})` : title;
    const tools = (
      <span className={`${s.tools} ${s.inHeading}`}>
        {tool(has ? `Edit the write-up of ${named}` : `Write up ${named}`, faPencil, () => openForm(id), `write-${id}`)}
        {has && tool(`Remove the write-up of ${named}`, faTrash, () => setConfirming(id), `rm-${id}`)}
      </span>
    );
    return (
      <div className={`${s.block} ${hidden || future ? s.dim : ''}`} key={id}>
        {has ? <Project item={{ ...item, description }} id={`edit-p-${id}`} tools={tools} /> : (
          <div className={`${cv.s} ${p.pj}`}>
            <h2>
              <Icon icon={ICONS[item.kind ?? 'project']} className={cv.i} />
              <span>{title}</span>
              <span className={p.tm}>{exp.startDate ? yearRange(exp.startDate, exp.endDate) : null}</span>
              {tools}
            </h2>
            <p className={p.muted}>No write-up yet: not on the portfolio page.</p>
          </div>
        )}
        {hidden && <span className={s.etag}>Hidden on the CV: not shown</span>}
        {future && <span className={s.etag}>Shown from {monthYear(exp.startDate!)}</span>}
        {confirming === id && (
          <div className={s.cf} role="group" aria-label={`Remove the write-up of ${title}?`}
               onKeyDown={(e) => { if (e.key === 'Escape') { focusNext.current = `rm-${id}`; setConfirming(null); } }}>
            <span>Remove this write-up? The CV entry stays. It goes when you save; Discard brings it back.</span>
            <button className={`${s.btn} ${s.danger}`} type="button"
                    onClick={() => { setText(id, ''); focusNext.current = `write-${id}`; setConfirming(null); }}>Remove</button>
            <button className={`${s.btn} ${s.gh}`} type="button" autoFocus
                    onClick={() => { focusNext.current = `rm-${id}`; setConfirming(null); }}>Keep</button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <EditBar changes={changes} saving={saving} onSave={() => void save()} onDiscard={() => void discard()} onClose={close} />
      <div inert={saving} className={s.still}>
        <div className={cv.sheet}>
          <h1 className={p.h1}>Portfolio</h1>
          <p className={p.lede}>
            Every CV entry can have a write-up. Visitors see the ones with text, newest first. Titles, dates, stack and
            links come from the CV page.
          </p>
          {items.length ? byRecency(items).map(entry) : <p className={p.muted}>The CV has no entries yet. <Link href="/resume">Add them on the CV page</Link>; each can then get a write-up here.</p>}
        </div>
      </div>
    </>
  );
}

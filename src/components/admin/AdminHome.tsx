import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '@/components/common/Icon';
import { faArrowDown, faArrowUp, faEye, faEyeSlash, faPencil, faPlusCircle, faTrash } from '@/components/common/icons';
import { HomePage, type HomeEdit } from '@/components/home/HomePage';
import type { HomeCard, HomeContent } from '@/content/home';
import { tempId, type Rec, type Records } from '@/lib/admin/draft';
import type { IResumeProps } from '@/lib/cv-types';

import { EditBar, ViewBar } from './AdminBar';
import { CARD_FIELDS, HOME_BLOCKS, HomeForm } from './homeForms';
import { Toasts, useToasts } from './Toasts';
import { useDraftEditor } from './useDraftEditor';
import s from './Admin.module.scss';

/** The admin's home page surface: the bar, the toasts and, while editing, the page with tools and inline forms. */

// `homeContent` first: the first save creates the single record before its cards, so a stale tab is refused there
// ("one record only") before it can write anything else.
const toRecords = ({ cards, ...texts }: HomeContent): Records => (texts._id
  ? { homeContent: [texts as Rec], homeCards: cards as unknown as Rec[] }
  : { homeContent: [], homeCards: [] });

/** Nothing stored yet: the draft starts with the defaults as new records. */
const defaultRecords = ({ cards, ...texts }: HomeContent): Records => ({
  homeContent: [{ ...texts, _id: tempId() }],
  homeCards: cards.map((card) => ({ ...card, _id: tempId() })),
});

const byOrder = (cards: Rec[]) => [...cards].sort((a, b) => Number(a.order) - Number(b.order));

type Block = keyof typeof HOME_BLOCKS;
type Open =
  | { kind: 'card'; id: string; fresh?: Rec }
  | { kind: 'block'; block: Block };

type Props = { data: IResumeProps; content: HomeContent; now: number };

export default function AdminHome({ data, content, now, editing, setEditing }: Props & {
  editing: boolean; setEditing: (editing: boolean) => void;
}) {
  const { toast, show } = useToasts();
  // After the editor closes, focus returns to Edit (it would otherwise fall to the page body).
  const [returned, setReturned] = useState(false);
  return (
    <>
      {editing
        ? <HomeEditor data={data} content={content} now={now} show={show}
                      onClose={() => { setReturned(true); setEditing(false); }} />
        : <ViewBar focusEdit={returned} onEdit={() => { show(null); setEditing(true); }} />}
      <Toasts toast={toast} />
    </>
  );
}

function HomeEditor({ data, content, now, show, onClose }: Props & {
  show: ReturnType<typeof useToasts>['show']; onClose: () => void;
}) {
  const initial = useMemo(() => toRecords(content), [content]);
  const [start] = useState(() => (content._id ? initial : defaultRecords(content)));
  const { draft, update, changes, saving, save, discard, close: closeEditor, form } = useDraftEditor({ initial, start, show, onClose });
  const [open, setOpenState] = useState<Open | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const focusNext = useRef<string | null>(null);

  // Nothing stored yet: say why the bar already counts changes.
  useEffect(() => {
    if (!content._id) show({ tone: 'status', text: 'These are the starting texts, not saved yet. Save to keep them.' }, { fade: true });
  }, [content._id, show]);

  useEffect(() => {
    // While saving the page is inert and cannot take focus: wait until it is editable again.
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

  const texts: Rec = draft.homeContent[0] ?? {};
  const cards = byOrder(draft.homeCards);
  const put = (collection: string, record: Rec) => update((d) => {
    const items = d[collection] ?? [];
    const exists = items.some((r) => r._id === record._id);
    return { ...d, [collection]: exists ? items.map((r) => (r._id === record._id ? record : r)) : [...items, record] };
  });
  const remove = (id: string) => update((d) => ({ ...d, homeCards: d.homeCards.filter((r) => String(r._id) !== id) }));
  const move = (id: string, by: -1 | 1) => update((d) => {
    const ordered = byOrder(d.homeCards);
    const i = ordered.findIndex((r) => String(r._id) === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ordered.length) return d;
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
    return { ...d, homeCards: ordered.map((r, order) => (r.order === order ? r : { ...r, order })) };
  });

  const toolButton = (label: string, icon: typeof faPencil, onClick: () => void, extra: { id?: string; disabled?: boolean } = {}) => (
    <button className={`${s.btn} ${s.ib}`} type="button" aria-label={label} title={label} id={extra.id}
            disabled={extra.disabled} onClick={onClick}>
      <Icon icon={icon} className={s.i} />
    </button>
  );

  const edit: HomeEdit = {
    block(kind, view) {
      const { label, fields } = HOME_BLOCKS[kind];
      const focusId = `edit-block-${kind}`;
      if (open?.kind === 'block' && open.block === kind) {
        return (
          <HomeForm collection="homeContent" record={texts} label={`Editing: ${label}`} fields={fields} handle={form}
                    onDone={(next) => { put('homeContent', next); close(focusId); }} onCancel={() => close(focusId)} />
        );
      }
      return (
        <div className={s.entry}>
          <span className={s.tools}>{toolButton(`Edit ${label}`, faPencil, () => openForm({ kind: 'block', block: kind }), { id: focusId })}</span>
          {view}
        </div>
      );
    },
    card(card: HomeCard, view) {
      const id = String(card._id);
      const record = card as unknown as Rec;
      const name = card.title || 'untitled card';
      if (open?.kind === 'card' && open.id === id) {
        return (
          <div>
            <HomeForm collection="homeCards" record={record} label={`Editing: ${name}`} fields={CARD_FIELDS} handle={form}
                      onDone={(next) => { put('homeCards', next); close(`edit-${id}`); }} onCancel={() => close(`edit-${id}`)} />
          </div>
        );
      }
      const hidden = !card.isVisible;
      const i = cards.findIndex((r) => String(r._id) === id);
      return (
        <div className={`${s.entry} ${hidden ? s.dim : ''}`}>
          <span className={s.tools}>
            {toolButton(`Edit ${name}`, faPencil, () => openForm({ kind: 'card', id }), { id: `edit-${id}` })}
            {toolButton(`Move ${name} up`, faArrowUp, () => move(id, -1), { disabled: i === 0 })}
            {toolButton(`Move ${name} down`, faArrowDown, () => move(id, 1), { disabled: i === cards.length - 1 })}
            {toolButton(hidden ? `Show ${name} to visitors` : `Hide ${name} from visitors`, hidden ? faEyeSlash : faEye,
              () => put('homeCards', { ...record, isVisible: hidden }))}
            {toolButton(`Delete ${name}`, faTrash, () => setConfirming(id), { id: `del-${id}` })}
          </span>
          {view}
          {hidden && <span className={s.etag}>Hidden from visitors</span>}
          {confirming === id && (
            <div className={s.cf} role="group" aria-label={`Delete ${name}?`}
                 onKeyDown={(e) => { if (e.key === 'Escape') { focusNext.current = `del-${id}`; setConfirming(null); } }}>
              <span>Delete this entry? It goes when you save; Discard brings it back.</span>
              <button className={`${s.btn} ${s.danger}`} type="button"
                      onClick={() => { remove(id); focusNext.current = 'add-card'; setConfirming(null); }}>Delete</button>
              <button className={`${s.btn} ${s.gh}`} type="button" autoFocus
                      onClick={() => { focusNext.current = `del-${id}`; setConfirming(null); }}>Keep</button>
            </div>
          )}
        </div>
      );
    },
    cardAdd() {
      if (open?.kind === 'card' && open.fresh) {
        const fresh = open.fresh;
        return (
          <HomeForm collection="homeCards" record={fresh} label="New card" fields={CARD_FIELDS} handle={form}
                    onDone={(next) => { put('homeCards', next); close(`edit-${String(fresh._id)}`); }}
                    onCancel={() => close('add-card')} />
        );
      }
      const order = cards.length ? Math.max(...cards.map((r) => Number(r.order))) + 1 : 0;
      return (
        <button className={s.add} type="button" id="add-card"
                onClick={() => openForm({ kind: 'card', id: '', fresh: { _id: tempId(), title: '', icon: 'code', order, isVisible: true } })}>
          <Icon icon={faPlusCircle} className={s.i} />Add card
        </button>
      );
    },
  };

  // A new card has only what was typed: the page needs every field.
  const shown = {
    ...content,
    ...texts,
    cards: cards.map((card) => ({ text: '', linkLabel: '', link: '', photoSrc: '', ...card })),
  } as unknown as HomeContent;

  return (
    <>
      <EditBar changes={changes} saving={saving} onSave={() => void save()}
               onDiscard={() => void discard()} onClose={closeEditor} />
      <div inert={saving} className={s.still}><HomePage data={data} now={now} content={shown} edit={edit} /></div>
    </>
  );
}

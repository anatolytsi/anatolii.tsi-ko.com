import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';

import { Icon } from '@/components/common/Icon';
import { faArrowDown, faArrowUp, faEye, faEyeSlash, faPlusCircle, faTrash } from '@/components/common/icons';
import { ENTRY_FORMS, fromForm, normalizeLink, toForm, type FieldSpec, type FormErrors, type FormValues, type Website } from '@/lib/admin/entry-form';
import { tempId, type Rec } from '@/lib/admin/draft';
import { sameValues } from '@/lib/admin/form-state';
import { validateRecord } from '@/lib/record-validation';

import s from './Admin.module.scss';

/**
 * What the editor asks of the open form. `commit` (before Save, Ctrl S): commit it, or say why not (its errors are
 * shown). `dirty` (before leaving): it holds text that differs from what it opened with.
 */
export type FormHandle = { commit: () => boolean; dirty: () => boolean };

type FormShell = {
  label: string;
  handle: Ref<FormHandle>;
  commit: () => boolean;
  onCancel: () => void;
  /** The form's current state; what it was on opening is what `dirty` compares against. */
  values: unknown;
  children: ReactNode;
  formError?: string;
  busy?: boolean;
};

/**
 * The frame of every inline form: Escape cancels (asking first if something was typed), Done commits; the first field
 * takes focus when it opens.
 */
export function Shell({ label, handle, commit, onCancel, values, children, formError, busy }: FormShell) {
  const ref = useRef<HTMLDivElement>(null);
  const [opened] = useState(() => values);
  const dirty = () => !sameValues(opened, values);
  const cancel = () => {
    if (dirty() && !window.confirm('Discard what you typed?')) return;
    onCancel();
  };
  useImperativeHandle(handle, () => ({ commit, dirty }));
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=file]), textarea')?.focus();
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) { e.stopPropagation(); cancel(); }
    // Enter in a one-line field is Done (as in any form); a text area keeps its new lines.
    const target = e.target as HTMLInputElement;
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && target.tagName === 'INPUT' && !['checkbox', 'file'].includes(target.type)) {
      e.preventDefault();
      commit();
    }
  };
  return (
    <div className={s.form} role="group" aria-label={label} ref={ref} onKeyDown={onKeyDown}>
      {children}
      {formError && <p className={s.formErr} role="alert">{formError}</p>}
      <div className={s.fa}>
        <button className={`${s.btn} ${s.gh}`} type="button" disabled={busy} onClick={cancel}>Cancel</button>
        <button className={s.btn} type="button" disabled={busy} onClick={() => commit()}>Done</button>
      </div>
    </div>
  );
}

/** Moves focus to the first field with an error after a failed Done. */
export const focusFirstError = (root: HTMLElement | null) =>
  requestAnimationFrame(() => root?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());

export function Field({ id, label, hint, error, wide, children }: {
  id: string; label: string; hint?: string; error?: string; wide?: boolean; children: ReactNode;
}) {
  return (
    <div className={`${s.fl} ${wide ? s.wide : ''}`}>
      <label htmlFor={id}>{label}{hint && <> <span className={s.hint}>{hint}</span></>}</label>
      {children}
      {error && <span className={s.ferr} id={`${id}-err`}>{error}</span>}
    </div>
  );
}

export const invalid = (id: string, error?: string) =>
  error ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-err` } : {};

function WebsitesField({ id, rows, errors, onChange }: {
  id: string; rows: Website[]; errors: FormErrors; onChange: (rows: Website[]) => void;
}) {
  const set = (i: number, patch: Partial<Website>) => onChange(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  return (
    <div className={s.rows} id={id}>
      {rows.map((row, i) => (
        <div key={i}>
          <div className={s.row}>
            <input aria-label={`Link ${i + 1} label`} value={row.name} placeholder="GitHub" onChange={(e) => set(i, { name: e.target.value })}
                   {...invalid(`${id}-${i}`, errors[`websites.${i}`])} />
            <input aria-label={`Link ${i + 1} address`} value={row.link} placeholder="https://" inputMode="url"
                   onChange={(e) => set(i, { link: e.target.value })} {...invalid(`${id}-${i}`, errors[`websites.${i}`])} />
            <button className={`${s.btn} ${s.ib}`} type="button" aria-label={`Remove link ${i + 1}`}
                    onClick={() => onChange(rows.filter((_, j) => j !== i))}><Icon icon={faTrash} className={s.i} /></button>
          </div>
          {errors[`websites.${i}`] && <span className={s.ferr} id={`${id}-${i}-err`}>{errors[`websites.${i}`]}</span>}
        </div>
      ))}
      {rows.length < 10 && (
        <button className={s.add} type="button" onClick={() => onChange([...rows, { name: '', link: '' }])}>
          <Icon icon={faPlusCircle} className={s.i} />Add link
        </button>
      )}
    </div>
  );
}

/** One CV entry (job, education, project, …) as a form in place. `onDone` gets the record to keep in the draft. */
export function EntryForm({ collection, record, label, handle, onDone, onCancel }: {
  collection: string; record: Rec; label: string; handle: Ref<FormHandle>;
  onDone: (record: Rec) => void; onCancel: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<FormValues>(() => toForm(collection, record));
  const [errors, setErrors] = useState<FormErrors>({});
  const set = (key: string, value: FormValues[string]) => setValues((current) => ({ ...current, [key]: value }));

  const commit = () => {
    const result = fromForm(collection, record, values);
    setErrors(result.errors);
    if (!result.record) { focusFirstError(root.current); return false; }
    onDone(result.record);
    return true;
  };

  const field = (spec: FieldSpec) => {
    const fid = `${id}-${spec.key}`;
    const error = errors[spec.key];
    if (spec.kind === 'websites') {
      return (
        <div className={`${s.fl} ${s.wide}`} key={spec.key}>
          <span className={s.lb} id={`${fid}-l`}>{spec.label} {spec.hint && <span className={s.hint}>{spec.hint}</span>}</span>
          <WebsitesField id={fid} rows={values.websites as Website[]} errors={errors} onChange={(rows) => set('websites', rows)} />
        </div>
      );
    }
    if (spec.kind === 'end') {
      const present = values.present === true;
      return (
        <Field key={spec.key} id={fid} label={spec.label} hint="e.g. Nov 2023" error={error}>
          <input id={fid} value={present ? '' : String(values.endDate ?? '')} disabled={present} autoComplete="off"
                 onChange={(e) => set('endDate', e.target.value)} {...invalid(fid, error)} />
          <span className={s.chk}>
            <input type="checkbox" id={`${fid}-p`} checked={present} onChange={(e) => set('present', e.target.checked)} />
            <label htmlFor={`${fid}-p`}>Present</label>
          </span>
        </Field>
      );
    }
    const common = {
      id: fid,
      value: String(values[spec.key] ?? ''),
      ...invalid(fid, error),
    };
    return (
      <Field key={spec.key} id={fid} label={spec.label} hint={spec.hint} error={error} wide={spec.wide}>
        {spec.kind === 'textarea'
          ? <textarea {...common} rows={6} onChange={(e) => set(spec.key, e.target.value)} />
          : <input {...common} autoComplete="off" inputMode={spec.kind === 'url' ? 'url' : undefined}
                   required={spec.required} onChange={(e) => set(spec.key, e.target.value)} />}
      </Field>
    );
  };

  return (
    <div ref={root}>
      <Shell label={label} handle={handle} commit={commit} onCancel={onCancel} values={values} formError={errors.form}>
        <div className={s.g2}>{(ENTRY_FORMS[collection] ?? []).map(field)}</div>
      </Shell>
    </div>
  );
}

// ---- Header (personal info) ----

type Info = Rec & { websites?: Record<string, string> };
const SITES = ['LinkedIn', 'GitHub', 'Website'] as const;

/** Uploads one image to `/api/<area>/file`; resolves to its URL. */
export async function uploadImage(file: File, area: 'resume' | 'portfolio' = 'resume'): Promise<string> {
  const body = new FormData();
  body.append('media', file);
  const response = await fetch(`/api/${area}/file`, { method: 'POST', body, credentials: 'same-origin' });
  const data = await response.json().catch(() => null);
  const url = data?.data?.urls?.[0];
  if (!response.ok || typeof url !== 'string') {
    throw new Error(typeof data?.error === 'string' ? data.error : `HTTP ${response.status}`);
  }
  return url;
}

export function HeaderForm({ record, handle, onDone, onCancel }: {
  record: Info; handle: Ref<FormHandle>; onDone: (record: Info) => void; onCancel: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const text = (key: string) => (typeof record[key] === 'string' ? (record[key] as string) : '');
  const [values, setValues] = useState(() => ({
    fullName: text('fullName'), title: text('title'), titleAt: text('titleAt'), address: text('address'),
    email: text('email'), phone: text('phone'), summary: text('summary'), photoSrc: text('photoSrc'),
    ...Object.fromEntries(SITES.map((site) => [site, record.websites?.[site] ?? ''])),
  } as Record<string, string>));
  const [errors, setErrors] = useState<FormErrors>({});
  const [uploading, setUploading] = useState(false);
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErrors((current) => ({ ...current, photo: '' }));
    try {
      set('photoSrc', await uploadImage(file));
    } catch (error) {
      setErrors((current) => ({ ...current, photo: `Upload failed: ${(error as Error).message}. Try a JPEG, PNG, WebP or GIF.` }));
    } finally {
      setUploading(false);
    }
  };

  const commit = () => {
    if (uploading) {
      setErrors((current) => ({ ...current, form: 'Wait for the photo upload to finish.' }));
      return false;
    }
    const next: Errors = {};
    if (!values.fullName.trim()) next.fullName = 'Enter your name';
    const websites: Record<string, string> = { ...(record.websites ?? {}) };
    for (const site of SITES) {
      const link = normalizeLink(values[site]);
      if (link === null) next[site] = 'Enter a web address, e.g. https://example.com';
      else websites[site] = link;
    }
    const email = values.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter an email address';
    const out: Info = { ...record, websites };
    const fields: Record<string, string> = {
      fullName: values.fullName.trim(), title: values.title.trim(), titleAt: values.titleAt.trim(),
      address: values.address.trim(), email, phone: values.phone.trim(), summary: values.summary.replace(/\s+$/, ''),
      photoSrc: values.photoSrc,
    };
    // An empty field the record never had stays absent, so opening and closing the form changes nothing.
    for (const [key, value] of Object.entries(fields)) if (value || record[key] !== undefined) out[key] = value;
    for (const site of SITES) if (!websites[site] && record.websites?.[site] === undefined) delete websites[site];
    if (!Object.keys(websites).length && record.websites === undefined) delete out.websites;
    const { _id, ...rest } = out;
    if (!Object.keys(next).length && !validateRecord('personalInfo', rest)) {
      next.form = "This can't be saved: a field is too long or has characters that are not allowed.";
    }
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError(root.current); return false; }
    onDone(out);
    return true;
  };

  const input = (key: string, label: string, hint?: string, extra: Record<string, unknown> = {}) => (
    <Field id={`${id}-${key}`} label={label} hint={hint} error={errors[key]}>
      <input id={`${id}-${key}`} value={values[key]} onChange={(e) => set(key, e.target.value)} {...invalid(`${id}-${key}`, errors[key])} {...extra} />
    </Field>
  );

  return (
    <div ref={root}>
      <Shell label="Editing: header" handle={handle} commit={commit} onCancel={onCancel} values={values} formError={errors.form} busy={uploading}>
        <div className={s.g2}>
          {input('fullName', 'Name', undefined, { autoComplete: 'name' })}
          <div className={s.fl}>
            <span className={s.lb}>Photo</span>
            <div className={s.photoRow}>
              {values.photoSrc && <img className={s.photoPrev} src={values.photoSrc} alt="Current photo" width={72} height={72} />}
              <input id={`${id}-photo`} className={s.file} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                     disabled={uploading} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }}
                     {...invalid(`${id}-photo`, errors.photo)} />
              <label htmlFor={`${id}-photo`} className={s.btn}>{values.photoSrc ? 'Replace photo' : 'Upload photo'}</label>
            </div>
            {uploading && <span className={s.hint} role="status">Uploading…</span>}
            {errors.photo && <span className={s.ferr} id={`${id}-photo-err`}>{errors.photo}</span>}
          </div>
          {input('title', 'Role', 'shown in blue: Role · Company')}
          {input('titleAt', 'Company')}
          {input('address', 'City')}
          {input('email', 'Email', undefined, { type: 'email', autoComplete: 'email' })}
          {input('phone', 'Phone', 'only in your own PDF', { type: 'tel', autoComplete: 'tel' })}
          {SITES.map((site) => <div key={site}>{input(site, site, 'https only', { inputMode: 'url' })}</div>)}
        </div>
        <Field id={`${id}-summary`} label="Summary" hint="Markdown" error={errors.summary} wide>
          <textarea id={`${id}-summary`} rows={5} value={values.summary} onChange={(e) => set('summary', e.target.value)} />
        </Field>
      </Shell>
    </div>
  );
}

type Errors = FormErrors;

// ---- Ordered rows: languages and interests ----

export type Row = Rec & { title: string; level?: string; order: number; isVisible: boolean };

/** Highest order first (as the sheet lists them); on Done the rows are renumbered n-1 … 0 in the shown order. */
const sortRows = (rows: Row[]) => [...rows].sort((a, b) => b.order - a.order);
const renumber = (rows: Row[]): Row[] => {
  // Already strictly descending in the shown order (nothing moved): keep the stored numbers, so nothing is resent.
  if (rows.every((row, i) => i === 0 || rows[i - 1].order > row.order)) return rows;
  return rows.map((row, i) => (row.order === rows.length - 1 - i ? row : { ...row, order: rows.length - 1 - i }));
};

function RowsEditor({ rows, onChange, withLevel, noun, errors }: {
  rows: Row[]; onChange: (rows: Row[]) => void; withLevel?: boolean; noun: string; errors: FormErrors;
}) {
  const set = (i: number, patch: Partial<Row>) => onChange(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const move = (i: number, by: number) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  return (
    <div className={s.rows}>
      {rows.map((row, i) => {
        const name = row.title || `${noun} ${i + 1}`;
        const error = errors[`row.${i}`];
        return (
          <div key={String(row._id)}>
            <div className={`${s.row} ${row.isVisible ? '' : s.hiddenRow}`}>
              <input aria-label={`${noun} ${i + 1}`} value={row.title} onChange={(e) => set(i, { title: e.target.value })}
                     {...invalid(`row-${row._id}`, error)} />
              {withLevel && (
                <input aria-label={`${name}: level`} placeholder="C1" value={row.level ?? ''} onChange={(e) => set(i, { level: e.target.value })} />
              )}
              <button className={`${s.btn} ${s.ib}`} type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <Icon icon={faArrowUp} className={s.i} />
              </button>
              <button className={`${s.btn} ${s.ib}`} type="button" aria-label={`Move ${name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                <Icon icon={faArrowDown} className={s.i} />
              </button>
              <button className={`${s.btn} ${s.ib}`} type="button"
                      aria-label={row.isVisible ? `Hide ${name} from visitors` : `Show ${name} to visitors`}
                      onClick={() => set(i, { isVisible: !row.isVisible })}>
                <Icon icon={row.isVisible ? faEye : faEyeSlash} className={s.i} />
              </button>
              <button className={`${s.btn} ${s.ib}`} type="button" aria-label={`Remove ${name}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                <Icon icon={faTrash} className={s.i} />
              </button>
            </div>
            {error && <span className={s.ferr} id={`row-${row._id}-err`}>{error}</span>}
          </div>
        );
      })}
      <button className={s.add} type="button"
              onClick={() => onChange([...rows, { _id: tempId(), title: '', ...(withLevel ? { level: '' } : {}), order: 0, isVisible: true }])}>
        <Icon icon={faPlusCircle} className={s.i} />Add {noun.toLowerCase()}
      </button>
    </div>
  );
}

const checkRows = (collection: string, rows: Row[], errors: FormErrors) => {
  rows.forEach((row, i) => {
    const { _id, ...rest } = row;
    if (!row.title.trim()) errors[`row.${i}`] = 'Enter a name or remove the row';
    else if (!validateRecord(collection, { ...rest, title: row.title.trim() })) errors[`row.${i}`] = 'Too long or has characters that are not allowed';
  });
};
const cleanRows = (rows: Row[]) =>
  renumber(rows.map((row) => ({ ...row, title: row.title.trim(), ...(row.level !== undefined ? { level: row.level.trim() } : {}) })));

/** Skills (Markdown, one group per paragraph) and the language rows shown as the Languages line. */
export function SkillsForm({ skills, languages, handle, onDone, onCancel }: {
  skills: Rec; languages: Row[]; handle: Ref<FormHandle>;
  onDone: (skills: Rec, languages: Row[]) => void; onCancel: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [markdown, setMarkdown] = useState(typeof skills.description === 'string' ? skills.description : '');
  const [rows, setRows] = useState(() => sortRows(languages));
  const [errors, setErrors] = useState<FormErrors>({});
  const commit = () => {
    const next: FormErrors = {};
    const description = markdown.replace(/\s+$/, '');
    if (!description.trim()) next.skills = 'Enter at least one skill group';
    else if (!validateRecord('skills', { description })) next.skills = 'Too long or has characters that are not allowed';
    checkRows('languages', rows, next);
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError(root.current); return false; }
    onDone({ ...skills, description }, cleanRows(rows));
    return true;
  };
  return (
    <div ref={root}>
      <Shell label="Editing: skills" handle={handle} commit={commit} onCancel={onCancel} values={{ markdown, rows }}>
        <Field id={`${id}-md`} label="Skills" hint='one group per paragraph: **Label** items' error={errors.skills} wide>
          <textarea id={`${id}-md`} rows={8} value={markdown} onChange={(e) => setMarkdown(e.target.value)} {...invalid(`${id}-md`, errors.skills)} />
        </Field>
        <div className={s.fl}>
          <span className={s.lb}>Languages <span className={s.hint}>language and level, shown as one row in Skills</span></span>
          <RowsEditor rows={rows} onChange={setRows} withLevel noun="Language" errors={errors} />
        </div>
      </Shell>
    </div>
  );
}

/** Interests: one row each, shown as one line. */
export function HobbiesForm({ hobbies, handle, onDone, onCancel }: {
  hobbies: Row[]; handle: Ref<FormHandle>; onDone: (hobbies: Row[]) => void; onCancel: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(() => sortRows(hobbies));
  const [errors, setErrors] = useState<FormErrors>({});
  const commit = () => {
    const next: FormErrors = {};
    checkRows('hobbies', rows, next);
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError(root.current); return false; }
    onDone(cleanRows(rows));
    return true;
  };
  return (
    <div ref={root}>
      <Shell label="Editing: interests" handle={handle} commit={commit} onCancel={onCancel} values={rows}>
        <div className={s.fl}><RowsEditor rows={rows} onChange={setRows} noun="Interest" errors={errors} /></div>
      </Shell>
    </div>
  );
}

// ---- Portfolio write-up ----

/** A project's write-up: Markdown, with images uploaded and inserted at the cursor. */
export function WriteupForm({ experienceId, title, description, handle, onDone, onCancel }: {
  experienceId: string; title: string; description: string; handle: Ref<FormHandle>;
  onDone: (description: string) => void; onCancel: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(description);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [note, setNote] = useState('');

  const insertImage = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError('');
    setNote('Uploading…');
    try {
      const url = await uploadImage(file, 'portfolio');
      const el = area.current;
      const at = el ? el.selectionStart : text.length;
      const placeholder = 'Describe the image';
      const snippet = `\n\n![${placeholder}](${url})\n\n`;
      setText((current) => current.slice(0, at) + snippet + current.slice(at));
      setNote('Image inserted: describe it inside the [ ].');
      // Select the placeholder, so typing replaces it.
      requestAnimationFrame(() => {
        const start = at + 4;
        el?.focus();
        el?.setSelectionRange(start, start + placeholder.length);
      });
    } catch (e) {
      setNote('');
      setError(`Upload failed: ${(e as Error).message}. Try a JPEG, PNG, WebP or GIF.`);
    } finally {
      setUploading(false);
    }
  };

  const commit = () => {
    if (uploading) { setError('Wait for the image upload to finish.'); return false; }
    const value = text.replace(/\s+$/, '');
    if (!validateRecord('expPortfolios', { experience: experienceId, description: value })) {
      setError("This can't be saved: the text is too long or has characters that are not allowed.");
      focusFirstError(root.current);
      return false;
    }
    onDone(value);
    return true;
  };

  return (
    <div ref={root}>
      <Shell label={`Write-up: ${title}`} handle={handle} commit={commit} onCancel={onCancel} values={text} busy={uploading}>
        <Field id={`${id}-md`} label="Write-up" wide error={error}
               hint="Markdown. The first image is shown beside the text; write what it shows inside the [ ]">
          <textarea id={`${id}-md`} ref={area} rows={12} value={text} onChange={(e) => setText(e.target.value)}
                    {...invalid(`${id}-md`, error)} />
        </Field>
        <div className={`${s.photoRow} ${s.fl}`}>
          <input id={`${id}-img`} className={s.file} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                 disabled={uploading} onChange={(e) => { void insertImage(e.target.files?.[0]); e.target.value = ''; }} />
          <label htmlFor={`${id}-img`} className={s.btn}>Insert image</label>
          <span className={s.hint} role="status">{note}</span>
        </div>
      </Shell>
    </div>
  );
}

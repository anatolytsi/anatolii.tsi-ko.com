import { useId, useRef, useState, type Ref } from 'react';

import type { Rec } from '@/lib/admin/draft';
import { normalizeLink, type FormErrors } from '@/lib/admin/entry-form';
import { validateRecord } from '@/lib/record-validation';

import { Field, focusFirstError, invalid, Shell, uploadImage, type FormHandle } from './forms';
import s from './Admin.module.scss';

/** The home page's inline forms: a block of texts, or one card. */

export type HomeField = {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'url' | 'photo';
  hint?: string;
  /** The whole width of the form: a textarea always, a line of text that would not fit half of it. */
  wide?: boolean;
};

export const HOME_BLOCKS: Record<'intro' | 'also' | 'beyond' | 'contact', { label: string; fields: HomeField[] }> = {
  intro: {
    label: 'intro',
    fields: [
      { key: 'headline', label: 'Headline', kind: 'text', wide: true, hint: 'one short sentence, shown large' },
      { key: 'intro', label: 'Intro', kind: 'textarea' },
      { key: 'techLine', label: 'Technologies', kind: 'text', wide: true, hint: 'a short line under the intro; may be empty' },
    ],
  },
  also: { label: 'closing line', fields: [{ key: 'alsoLine', label: 'Closing line of the list', kind: 'text', wide: true, hint: 'may be empty' }] },
  beyond: {
    label: 'away from work',
    fields: [
      { key: 'beyondWork', label: 'Away from work', kind: 'textarea' },
      { key: 'beyondPhoto', label: 'Photo', kind: 'photo' },
    ],
  },
  contact: { label: 'contact line', fields: [{ key: 'contactLine', label: 'Contact line', kind: 'text', wide: true, hint: 'above the email address; may be empty' }] },
};

export const CARD_FIELDS: HomeField[] = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'place', label: 'Where and when', kind: 'text', hint: 'e.g. Example Corp, since 2023' },
  { key: 'text', label: 'Text', kind: 'textarea' },
  { key: 'linkLabel', label: 'Link label', kind: 'text', hint: 'the link shows when both are set' },
  { key: 'link', label: 'Link', kind: 'url', hint: 'https only' },
  { key: 'photoSrc', label: 'Photo', kind: 'photo' },
];

export function HomeForm({ collection, record, label, fields, handle, onDone, onCancel }: {
  collection: 'homeContent' | 'homeCards'; record: Rec; label: string; fields: HomeField[]; handle: Ref<FormHandle>;
  onDone: (record: Rec) => void; onCancel: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState(() => Object.fromEntries(
    fields.map((f) => [f.key, typeof record[f.key] === 'string' ? (record[f.key] as string) : '']),
  ) as Record<string, string>);
  const [errors, setErrors] = useState<FormErrors>({});
  const [uploading, setUploading] = useState(false);
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));

  const upload = async (key: string, file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErrors((current) => ({ ...current, [key]: '', form: '' }));
    try {
      set(key, await uploadImage(file));
    } catch (error) {
      setErrors((current) => ({ ...current, [key]: `Upload failed: ${(error as Error).message}. Try a JPEG, PNG, WebP or GIF.` }));
    } finally {
      setUploading(false);
    }
  };

  const commit = () => {
    if (uploading) {
      setErrors((current) => ({ ...current, form: 'Wait for the photo upload to finish.' }));
      return false;
    }
    const next: FormErrors = {};
    const out: Rec = { ...record };
    for (const field of fields) {
      let value = values[field.key].replace(/\s+$/, '');
      if (field.kind === 'url') {
        const link = normalizeLink(value);
        if (link === null) next[field.key] = 'Enter a web address, e.g. https://example.com';
        else value = link;
      }
      // An empty field the record never had stays absent, so opening and closing a form changes nothing.
      if (value || record[field.key] !== undefined) out[field.key] = value;
    }
    if (collection === 'homeCards' && !values.title.trim()) next.title = 'Enter the title';
    const { _id, ...rest } = out;
    if (!Object.keys(next).length && !validateRecord(collection, rest)) {
      next.form = "This can't be saved: a field is too long or has characters that are not allowed.";
    }
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError(root.current); return false; }
    onDone(out);
    return true;
  };

  const control = (field: HomeField) => {
    const fid = `${id}-${field.key}`;
    const error = errors[field.key];
    if (field.kind === 'photo') {
      return (
        <div className={`${s.fl} ${s.wide}`} key={field.key}>
          <span className={s.lb}>{field.label}</span>
          <div className={s.photoRow}>
            {values[field.key] && <img className={s.photoPrev} src={values[field.key]} alt="Current photo" width={72} height={72} />}
            <input id={fid} className={s.file} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                   disabled={uploading} onChange={(e) => { void upload(field.key, e.target.files?.[0]); e.target.value = ''; }}
                   {...invalid(fid, error)} />
            <label htmlFor={fid} className={s.btn}>{values[field.key] ? 'Replace photo' : 'Upload photo'}</label>
            {values[field.key] && (
              <button className={`${s.btn} ${s.gh}`} type="button" disabled={uploading} onClick={() => set(field.key, '')}>
                Remove photo
              </button>
            )}
          </div>
          {uploading && <span className={s.hint} role="status">Uploading…</span>}
          {error && <span className={s.ferr} id={`${fid}-err`}>{error}</span>}
        </div>
      );
    }
    const common = { id: fid, value: values[field.key], ...invalid(fid, error) };
    return (
      <Field key={field.key} id={fid} label={field.label} hint={field.hint} error={error} wide={field.wide || field.kind === 'textarea'}>
        {field.kind === 'textarea' ? (
          <textarea {...common} rows={4} onChange={(e) => set(field.key, e.target.value)} />
        ) : (
          <input {...common} autoComplete="off" inputMode={field.kind === 'url' ? 'url' : undefined}
                 onChange={(e) => set(field.key, e.target.value)} />
        )}
      </Field>
    );
  };

  return (
    <div ref={root}>
      <Shell label={label} handle={handle} commit={commit} onCancel={onCancel} values={values} formError={errors.form} busy={uploading}>
        <div className={s.g2}>{fields.map(control)}</div>
      </Shell>
    </div>
  );
}

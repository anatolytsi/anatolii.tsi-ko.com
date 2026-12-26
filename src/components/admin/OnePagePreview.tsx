import { useEffect, useState } from 'react';

import type { OnePagePreview as Preview } from '@/lib/page-exports';

import s from './Admin.module.scss';

/**
 * The one-page PDF of the saved CV, made on the server: the bar needs its length after every save, the preview its
 * picture. `data`: the page's data; a save replaces it and this loads again. `enabled`: not while editing.
 */
export function useOnePagePreview(data: object, enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data: object; attempt: number; preview: Preview | null } | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const abort = new AbortController();
    fetch('/api/resume/one-page-preview', { credentials: 'same-origin', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((preview: Preview) => setResult({ data, attempt, preview }))
      .catch(() => { if (!abort.signal.aborted) setResult({ data, attempt, preview: null }); });
    return () => abort.abort();
  }, [data, attempt, enabled]);

  const current = result?.data === data ? result : null;
  return {
    preview: current?.preview ?? null,
    failed: !!current && !current.preview, // stays true during a retry, so its button keeps the focus
    loading: current?.attempt !== attempt,
    retry: () => setAttempt(attempt + 1),
  };
}

/** The picture, with a line where page 1 ends. */
export function OnePagePreview({ preview, failed, loading, retry }: ReturnType<typeof useOnePagePreview>) {
  const over = !!preview && preview.pages > 1;
  return (
    <section className={s.pv} aria-label="One-page PDF preview" aria-busy={loading}>
      <p className={s.pvn} role="status">
        {loading ? 'Making the preview…'
          : failed ? 'The preview could not be made.'
            : over ? 'Entries on or below the line go to the next page.' : 'It fits on one page.'}
        {failed && <button className={s.btn} type="button" aria-disabled={loading} onClick={() => { if (!loading) retry(); }}>Try again</button>}
      </p>
      {preview && (
        <div className={s.pvp}>
          <img src={preview.image} alt={`The one-page PDF as visitors get it, ${over ? `${preview.pages} pages long` : 'one page'}`} />
          {over && <div className={s.pvo} style={{ top: `${preview.pageEnd * 100}%` }} aria-hidden="true"><span>Page 1 ends here</span></div>}
        </div>
      )}
    </section>
  );
}

import { useEffect, useState } from 'react';

import type { OnePagePreview as Preview } from '@/lib/page-exports';

import s from './Admin.module.scss';

/**
 * The one-page PDF of the saved CV as a picture, with a line where page 1 ends. `data`: the page's data; a save
 * replaces it, and the picture is made again.
 */
export function OnePagePreview({ data, onPages }: { data: object; onPages: (pages: number) => void }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ data: object; attempt: number; preview: Preview | null } | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/resume/one-page-preview', { credentials: 'same-origin', signal: abort.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((preview: Preview) => { setResult({ data, attempt, preview }); onPages(preview.pages); })
      .catch(() => { if (!abort.signal.aborted) setResult({ data, attempt, preview: null }); });
    return () => abort.abort();
  }, [data, attempt, onPages]);

  const current = result?.data === data && result.attempt === attempt ? result : null;
  const preview = current?.preview;
  const over = !!preview && preview.pages > 1;
  return (
    <section className={s.pv} aria-label="One-page PDF preview" aria-busy={!current}>
      <p className={s.pvn} role="status">
        {!current ? 'Making the preview…'
          : !preview ? 'The preview could not be made. '
            : over ? 'Everything below the line falls on the next page.' : 'It fits on one page.'}
        {current && !preview && <button className={s.btn} type="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>}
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

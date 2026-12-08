import { useCallback, useEffect, useRef, useState } from 'react';

import s from './Admin.module.scss';

/**
 * Admin feedback (mockup "States"): a small dark toast at the bottom. Two live regions stay in the page (a region
 * added together with its text is often not announced): `status` for progress and success, `alert` for failures.
 * A failure stays until the next save or a click on its action; a success fades after a few seconds.
 */
export type Toast = { tone: 'status' | 'alert'; text: string; action?: { label: string; run: () => void } };

const SUCCESS_MS = 5000;

export function useToasts() {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((next: Toast | null, { fade = false } = {}) => {
    clearTimeout(timer.current);
    setToast(next);
    if (next && fade) timer.current = setTimeout(() => setToast(null), SUCCESS_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, show };
}

export function Toasts({ toast }: { toast: Toast | null }) {
  const status = toast?.tone === 'status' ? toast : null;
  const alert = toast?.tone === 'alert' ? toast : null;
  return (
    <div className={s.toasts}>
      <div className={s.toast} role="status">{status && <span>{status.text}</span>}</div>
      <div className={s.toast} role="alert">
        {alert && <span>{alert.text}</span>}
        {alert?.action && <button className={s.btn} type="button" onClick={alert.action.run}>{alert.action.label}</button>}
      </div>
    </div>
  );
}

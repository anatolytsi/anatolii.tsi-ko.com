import Router from 'next/router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { countChanges, saveDraft, type Records } from '@/lib/admin/draft';
import { leavePrompt } from '@/lib/admin/form-state';

import type { FormHandle } from './forms';
import type { Toast } from './Toasts';

type Show = (toast: Toast | null, options?: { fade?: boolean }) => void;

/**
 * The editing session shared by the CV and portfolio editors: the draft, the open form, Save (button and Ctrl S),
 * Discard, and the guard against leaving with unsaved changes or typed text. `onClose` returns the page to viewing; after a
 * save the page data is reloaded first (Router.replace), so the sheet shows what the server stored.
 */
export function useDraftEditor({ initial, start = initial, show, onClose }: {
  /** What the server holds. */
  initial: Records;
  /** The draft on opening, when it differs from that: content not stored yet counts as unsaved. */
  start?: Records;
  show: Show;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraftState] = useState(start);
  const [saving, setSaving] = useState(false);
  // Mirrors of the state for Save: a form's Done updates the draft in the same tick as the save that follows it.
  const savedRef = useRef(initial);
  const draftRef = useRef(start);
  const savingRef = useRef(false);
  // A write was sent since the page loaded (its answer may have been lost, so it may be live on the server).
  const attemptedRef = useRef(false);
  const leaving = useRef(false);
  const form = useRef<FormHandle | null>(null);
  // Retry in the failure toast calls the current save.
  const saveRef = useRef<() => Promise<void>>(async () => {});

  const update = useCallback((change: (draft: Records) => Records) => {
    draftRef.current = change(draftRef.current);
    setDraftState(draftRef.current);
  }, []);

  const changes = useMemo(() => countChanges(saved, draft), [saved, draft]);

  const save = useCallback(async () => {
    if (savingRef.current) return;
    // Commit the open form first; if it has errors, they are shown and nothing is sent.
    if (form.current && !form.current.commit()) return;
    if (!countChanges(savedRef.current, draftRef.current)) { show(null); onClose(); return; }
    savingRef.current = true;
    setSaving(true);
    show({ tone: 'status', text: 'Saving…' });
    const outcome = await saveDraft(savedRef.current, draftRef.current);
    if (outcome.attempted) attemptedRef.current = true;
    savedRef.current = outcome.saved;
    draftRef.current = outcome.draft;
    setSaved(outcome.saved);
    setDraftState(outcome.draft);
    if (!outcome.ok) {
      savingRef.current = false;
      setSaving(false);
      show({
        tone: 'alert',
        text: `Couldn't save: ${outcome.message}. Your changes are still here.`,
        action: { label: 'Retry', run: () => { void saveRef.current(); } },
      });
      return;
    }
    leaving.current = true;
    try {
      await Router.replace(Router.asPath, undefined, { scroll: false });
    } catch {
      window.location.reload();
      return;
    }
    savingRef.current = false;
    setSaving(false);
    show({ tone: 'status', text: 'Saved. PDFs will rebuild on the next download.' }, { fade: true });
    onClose();
  }, [show, onClose]);

  useEffect(() => { saveRef.current = save; }, [save]);

  /** "Close" (no changes yet): an open form may hold typed text; commit it, and stay if that made a change. */
  const close = useCallback(() => {
    if (form.current && !form.current.commit()) return;
    if (countChanges(savedRef.current, draftRef.current)) return;
    show(null);
    onClose();
  }, [show, onClose]);

  const discard = useCallback(async () => {
    // Part of an earlier, failed save may have landed (or its answer was lost): reload, so the page shows what the server holds.
    const landed = savedRef.current !== initial || attemptedRef.current;
    savedRef.current = draftRef.current = initial;
    show(null);
    if (landed) {
      leaving.current = true;
      savingRef.current = true;
      setSaving(true); // inert sheet, disabled bar while the page reloads
      await Router.replace(Router.asPath, undefined, { scroll: false }).catch(() => window.location.reload());
    }
    onClose();
  }, [initial, show, onClose]);

  // Ctrl S / Cmd S saves while editing.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [save]);

  // Leaving with unsaved changes, or text in the open form, asks first: the browser's own prompt on reload/close, a
  // confirm on in-app links. The form is asked at the moment of leaving.
  useEffect(() => {
    const prompt = () => (leaving.current ? null : leavePrompt(changes, !!form.current?.dirty()));
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (!prompt()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const routeChange = () => {
      const question = prompt();
      if (!question || window.confirm(question)) return;
      Router.events.emit('routeChangeError', new Error('Navigation cancelled'), Router.asPath, { shallow: false });
      // The Pages Router has no cancel API; throwing from this event is the usual workaround (it stops the change).
      throw 'Navigation cancelled: unsaved changes';
    };
    window.addEventListener('beforeunload', beforeUnload);
    Router.events.on('routeChangeStart', routeChange);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      Router.events.off('routeChangeStart', routeChange);
    };
  }, [changes]);

  return { draft, saved, update, changes, saving, save, discard, close, form };
}

import { useState, type ReactNode } from 'react';

import { Icon } from '@/components/common/Icon';
import { faPencil, faSave } from '@/components/common/icons';

import s from './Admin.module.scss';

/** Downloads the admin JSON export of `/api/<area>` as `<yyyymmdd>_<area>Data.json`. */
export async function exportJson(area: 'resume' | 'portfolio'): Promise<void> {
  const response = await fetch(`/api/${area}`, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const href = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = href;
  link.download = `${new Date().toISOString().slice(0, 10).replaceAll('-', '')}_${area}Data.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

/** Viewing: the page as visitors see it, plus this bar. */
export function ViewBar({ onEdit, onExport, focusEdit, note = 'You see the page as visitors do, plus this bar.', children }: {
  onEdit: () => void; onExport?: () => void; focusEdit?: boolean; note?: string; children?: ReactNode;
}) {
  return (
    <div className={s.adm}>
      <span className={s.st}><b>Admin</b> · {note}</span>
      <span className={s.acts}>
        <button className={s.btn} type="button" autoFocus={focusEdit} onClick={onEdit}><Icon icon={faPencil} className={s.i} />Edit</button>
        {children}
        {onExport && <button className={`${s.btn} ${s.gh}`} type="button" onClick={onExport}>Export JSON</button>}
      </span>
    </div>
  );
}

/** Editing: sticky under the nav; Discard asks inline when there is something to lose. */
export function EditBar({ changes, saving, onSave, onDiscard, onClose }: {
  changes: number; saving: boolean; onSave: () => void; onDiscard: () => void; onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const label = saving ? 'Saving…' : changes ? `${changes} unsaved ${changes === 1 ? 'change' : 'changes'}` : 'No changes yet';
  if (confirming && !saving) {
    return (
      <div className={`${s.adm} ${s.ed}`} role="group" aria-label="Discard changes"
           onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(false); }}>
        <span className={s.st}><span className={s.dot} /><b>Discard {changes} unsaved {changes === 1 ? 'change' : 'changes'}?</b></span>
        <span className={s.acts}>
          <button className={`${s.btn} ${s.gh}`} type="button" autoFocus onClick={() => setConfirming(false)}>Keep editing</button>
          <button className={`${s.btn} ${s.danger}`} type="button" onClick={() => { setConfirming(false); onDiscard(); }}>Discard</button>
        </span>
      </div>
    );
  }
  return (
    <div className={`${s.adm} ${s.ed}`}>
      <span className={s.st}><span className={s.dot} /><b>Editing</b> · {label}</span>
      <span className={s.acts}>
        {/* First control of the bar: takes focus when editing starts and after "Keep editing". */}
        <button className={`${s.btn} ${s.gh}`} type="button" disabled={saving} autoFocus
                onClick={() => (changes ? setConfirming(true) : onClose())}>
          {changes ? 'Discard' : 'Close'}
        </button>
        <button className={`${s.btn} ${s.pr}`} type="button" disabled={saving} onClick={onSave} aria-keyshortcuts="Control+S Meta+S">
          <Icon icon={faSave} className={s.i} />Save <kbd>Ctrl S</kbd>
        </button>
      </span>
    </div>
  );
}

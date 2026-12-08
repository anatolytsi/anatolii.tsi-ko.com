import { useEffect, useState, type ComponentType } from 'react';

import { reportApiError } from './api-helpers';
import type { DatePickerEditorProps } from './DatePickerEditor';
import { StaticDate } from './StaticDate';

type Editor = ComponentType<DatePickerEditorProps>;

// The editor chunk (react-datepicker, date-fns, floating-ui and the picker CSS) loads only when a field is editable.
// Unlike next/dynamic, the field keeps showing its value while the chunk loads, and a failed load (stale chunks after
// a deploy, offline) is reported and retried on the next edit instead of leaving the field blank.
let loadedEditor: Editor | null = null;
let pendingEditor: Promise<Editor> | null = null;
const loadEditor = () => pendingEditor ??= import('./DatePickerEditor').then(
    (module) => (loadedEditor = module.default),
    (error) => { pendingEditor = null; throw error; },
);

export interface DatePickerProps extends DatePickerEditorProps {
    readOnly: boolean;
}

export const DatePicker = ({ readOnly, ...props }: DatePickerProps) => {
    const [Editor, setEditor] = useState<Editor | null>(() => loadedEditor);

    useEffect(() => {
        if (readOnly || Editor) return;
        let active = true;
        loadEditor().then(
            (loaded) => { if (active) setEditor(() => loaded); },
            (error) => reportApiError('Loading the date editor', error),
        );
        return () => { active = false; };
    }, [readOnly, Editor]);

    return readOnly || !Editor ? <StaticDate {...props} /> : <Editor {...props} />;
};

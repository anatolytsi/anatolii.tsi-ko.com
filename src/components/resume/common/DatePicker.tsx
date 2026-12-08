import dynamic from 'next/dynamic';

import type { DatePickerEditorProps } from './DatePickerEditor';
import { StaticDate } from './StaticDate';

// The editor chunk (react-datepicker, date-fns, floating-ui and the picker CSS) loads only when a field is editable.
const DatePickerEditor = dynamic(() => import('./DatePickerEditor'), { ssr: false });

export interface DatePickerProps extends DatePickerEditorProps {
    readOnly: boolean;
}

export const DatePicker = ({ readOnly, ...props }: DatePickerProps) =>
    readOnly ? <StaticDate {...props} /> : <DatePickerEditor {...props} />;

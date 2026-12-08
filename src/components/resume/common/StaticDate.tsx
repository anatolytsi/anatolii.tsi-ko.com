/**
 * Read-only date field for visitors and exports. It renders the same markup react-datepicker renders for a
 * read-only input, so the existing styles apply, without shipping react-datepicker, date-fns and floating-ui
 * to visitors. Editing loads the real picker on demand (see DatePicker.tsx).
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Formats a date in local time with the date-fns tokens used on the site: yyyy, MMM, MM and dd. */
export const formatDate = (date: Date, pattern: string): string =>
    pattern.replace(/yyyy|MMM|MM|dd/g, (token) => {
        switch (token) {
            case 'yyyy': return String(date.getFullYear()).padStart(4, '0');
            case 'MMM': return MONTHS[date.getMonth()];
            case 'MM': return pad2(date.getMonth() + 1);
            default: return pad2(date.getDate());
        }
    });

export interface DateFieldProps {
    selected: Date | null;
    dateFormat: string;
    wrapperClassName?: string;
    className?: string;
    placeholderText?: string;
}

export const StaticDate = ({ selected, dateFormat, wrapperClassName, className = '', placeholderText }: DateFieldProps) => {
    const value = selected && Number.isFinite(selected.getTime()) ? formatDate(selected, dateFormat) : '';
    return (
        <div className={wrapperClassName ? `react-datepicker-wrapper ${wrapperClassName}` : 'react-datepicker-wrapper'}>
            <div className="react-datepicker__input-container">
                <input type="text" value={value} placeholder={placeholderText} className={className} readOnly />
            </div>
        </div>
    );
};

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactDatePicker from 'react-datepicker';
import { format } from 'date-fns';
import { describe, expect, it } from 'vitest';

import { formatDate, StaticDate } from '@/components/resume/common/StaticDate';

const DATES = [
    new Date(2024, 0, 1), new Date(2023, 11, 31), new Date(1999, 4, 9), new Date(2020, 1, 29, 23, 59),
    new Date(1850, 6, 4), new Date(2199, 8, 15), new Date(2010, 9, 10, 0, 0, 1),
];
const FORMATS = ['MMM yyyy', 'dd.MM.yyyy'];

describe('StaticDate', () => {
    it.each(FORMATS)('formats %s exactly like date-fns', (pattern) => {
        for (const date of DATES) expect(formatDate(date, pattern)).toBe(format(date, pattern));
    });

    // The visitor view must keep react-datepicker's read-only markup, which the résumé styles and exports target.
    it.each([
        { selected: new Date(2021, 2, 5), dateFormat: 'dd.MM.yyyy', wrapperClassName: 'a b', className: '' },
        { selected: new Date(2021, 2, 5), dateFormat: 'MMM yyyy', wrapperClassName: 'w', className: '' },
        { selected: null, dateFormat: 'dd.MM.yyyy', wrapperClassName: 'w current', className: '', placeholderText: 'Current' },
        { selected: new Date(1990, 10, 20), dateFormat: 'dd.MM.yyyy' },
    ])('renders the same markup as a read-only react-datepicker (%#)', (props) => {
        const ours = renderToStaticMarkup(createElement(StaticDate, props));
        const theirs = renderToStaticMarkup(createElement(ReactDatePicker as any, { ...props, readOnly: true, onChange: () => {} }));
        expect(ours).toBe(theirs);
    });

    it('renders an invalid date as empty', () => {
        expect(renderToStaticMarkup(createElement(StaticDate, { selected: new Date(NaN), dateFormat: 'dd.MM.yyyy' })))
            .toContain('value=""');
    });
});

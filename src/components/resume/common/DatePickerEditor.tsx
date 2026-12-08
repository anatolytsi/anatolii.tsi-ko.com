import { getMonth, getYear } from 'date-fns';
import { range } from 'lodash';
import ReactDatePicker, { ReactDatePickerCustomHeaderProps } from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import type { DateFieldProps } from './StaticDate';

// Admin-only: loaded on demand by DatePicker.tsx, so visitors never download react-datepicker or its CSS.

const DatePickerHeader = ({ date,
                            changeYear,
                            changeMonth,
                            decreaseMonth,
                            increaseMonth,
                            prevMonthButtonDisabled,
                            nextMonthButtonDisabled }: ReactDatePickerCustomHeaderProps) => {
    const years = range(1990, getYear(new Date()) + 1, 1);
    const months = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    return (
        <div
            style={{
                margin: 10,
                display: "flex",
                justifyContent: "center",
            }}
        >
            <button onClick={decreaseMonth} disabled={prevMonthButtonDisabled}>
                {"<"}
            </button>
            <select
                value={getYear(date)}
                onChange={({ target: { value } }) => changeYear(parseInt(value))}
            >
            {years.map((option) => (
                <option key={option} value={option}>
                    {option}
                </option>
            ))}
            </select>

            <select
                value={months[getMonth(date)]}
                onChange={({ target: { value } }) =>
                    changeMonth(months.indexOf(value))
                }
            >
            {months.map((option) => (
                <option key={option} value={option}>
                    {option}
                </option>
            ))}
            </select>

            <button onClick={increaseMonth} disabled={nextMonthButtonDisabled}>
                {">"}
            </button>
        </div>
    );
}

export interface DatePickerEditorProps extends DateFieldProps {
    onChange: (date: Date | null) => void;
    /** Month and year dropdowns from 1990 on; the birthday picker keeps the default header. */
    customHeader?: boolean;
}

const DatePickerEditor = ({ customHeader = true, ...props }: DatePickerEditorProps) => (
    <ReactDatePicker
        {...props}
        renderCustomHeader={customHeader ? DatePickerHeader : undefined}
    />
);

export default DatePickerEditor;
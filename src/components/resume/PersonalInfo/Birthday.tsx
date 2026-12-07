import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

import { IPersonalInfoCommonProps } from "./common"
import { faBirthdayCake } from "@fortawesome/free-solid-svg-icons";
import { useEffect, useState } from "react";

export const Birthday = ({ personalInfo, styles, setter, keyDown, isEditing }: IPersonalInfoCommonProps) => {
    const getBirthday = (value: unknown): Date | null => {
        const timestamp = typeof value === 'number' ? value : typeof value === 'string' && value ? Date.parse(value) : NaN;
        if (!Number.isFinite(timestamp) || timestamp < Date.UTC(1800, 0, 1) || timestamp > Date.UTC(2200, 0, 1)) return null;
        return new Date(timestamp);
    };
    const getYears = (birthdayDate: Date | null): number | null => {
        if (!birthdayDate) return null;
        const ageDate = new Date(Date.now() - birthdayDate.getTime());
        return Math.abs(ageDate.getUTCFullYear() - 1970);
    };
    const birthdayUnnormal = getBirthday(personalInfo?.birthday);
    const [age, setAge] = useState<number | null>(() => getYears(birthdayUnnormal));
  
    useEffect(() => {
        setAge(getYears(getBirthday(personalInfo?.birthday)));
    }, [personalInfo?.birthday]);

    return (
      <div className={styles.contactItem}>
        <FontAwesomeIcon icon={faBirthdayCake} />
        <DatePicker
          wrapperClassName={styles.birthday}
          selected={birthdayUnnormal ? new Date(birthdayUnnormal.getTime() - birthdayUnnormal.getTimezoneOffset() * -60000) : null}
          className={isEditing ? styles.editingBirthday : ''}
          readOnly={!isEditing}
          onChange={(birthday: Date) => setter({ ...personalInfo, birthday: birthday.toString() })}
          dateFormat="dd.MM.yyyy"
        />
        {age !== null && <div className={styles.years}>({age} years)</div>}
      </div>
    );
}

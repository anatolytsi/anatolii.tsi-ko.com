import dynamic from 'next/dynamic';
import React, { useState } from 'react';
import { useSaveOnEditModeToggle } from '../common/useSaveOnEditModeToggle';
import styles from './PersonalInfo.module.scss';
import { compUpdate } from '../common/api-helpers';
import { IPersonalInfo, IPersonalInfoCommonProps } from './common';
import { ExternalLinks } from './ExternalLinks';
import { Email } from './Email';
import { Phone } from './Phone';
import { Address } from './Address';
import { Birthday } from './Birthday';
import { FullName } from './FullName';
import { TitleLine } from './TitleLine';
import { Photo } from './Photo';
import { Summary } from './Summary';
import { EditButton } from './EditButton';

interface PersonalInfoProps {
  data: IPersonalInfo
  editModeEnabled: boolean
  forExport?: boolean
  singlePage?: boolean
}

export function PersonalInfo({ data, editModeEnabled, forExport=false, singlePage=false }: PersonalInfoProps) {
  const [personalInfo, setPersonalInfo] = React.useState<IPersonalInfo>(data);
  const [isEditing, setIsEditing] = useState(false);

  const handleEdit = () => {
    setIsEditing(true);
  };

  const saveValue = (next: IPersonalInfo) => {
    setIsEditing(false);
    compUpdate('resume', 'personalInfo', next, next._id);
  };

  const handleSave = () => saveValue(personalInfo);

  useSaveOnEditModeToggle(editModeEnabled, isEditing, handleSave);

  const handleKeyDown = (event: any) => {
    if (isEditing) {
      let charCode = String.fromCharCode(event.which).toLowerCase();
      if((event.ctrlKey || event.metaKey) && charCode === 's') {
        event.preventDefault();
        if (event.target.id && event.target.innerText && event.target.id in personalInfo) {
          const next = {...personalInfo, [`${event.target.id}`]: event.target.innerText};
          setPersonalInfo(next);
          saveValue(next);
        }
      }
    }
  }

  const commonProps: IPersonalInfoCommonProps = {
    isEditing: isEditing, 
    personalInfo: personalInfo, 
    setter: setPersonalInfo, 
    styles: styles,
    keyDown: handleKeyDown,
    forExport: forExport,
    editModeEnabled: editModeEnabled,
    setSave: handleSave,
    setEdit: handleEdit
  }

  return (
    <div className={`${styles.personalInfoEdit} ${forExport ? styles.forExport : ''} ${singlePage ? styles.singlePage : ''}`}>
      <div className={styles.personalInfo}>
        <div className={styles.left}>
          <Photo {...commonProps}/>
          <div className={styles.contact}>
            <FullName {...commonProps}/>
            <TitleLine {...commonProps}/>
            <Birthday {...commonProps}/>
            <Address {...commonProps}/>
            <Email {...commonProps}/>
            <Phone {...commonProps}/>
            <ExternalLinks {...commonProps}/>
          </div>
        </div>
        <div className={styles.right}>
          <Summary {...commonProps}/>
        </div>
      </div>
      <EditButton {...commonProps}/>
    </div>
  );
}
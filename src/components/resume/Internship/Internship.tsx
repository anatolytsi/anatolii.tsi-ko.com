import { useState } from 'react';
import { useSaveOnEditModeToggle } from '../common/useSaveOnEditModeToggle';

import { Content, Dates, Description, EditableContent, Header, HeaderLine, Place, Title, Topic, handleExpKeyDown } from '../Experience';
import styles from './Internship.module.scss';
import { ICommonExperienceProps, IExperience, IExperienceProps } from '../Experience/common';

export interface IInternship extends IExperience {
    place: string
    placeLink?: string
    placeLocation?: string
    topic?: string
}

interface IInternshipProps extends IExperienceProps {
    experience: IInternship
    onUpdate: any
    onDelete: any
    editModeEnabled: boolean
    isLast: boolean
    forExport: boolean
}

export function Internship({ experience: internship, onUpdate, onDelete, editModeEnabled, isLast, forExport=false }: IInternshipProps) {
  const [experience, setExperience] = useState(internship);
  const [isEditing, setIsEditing] = useState(false);

  const saveValue = (next: typeof experience) => {
    setIsEditing(false);
    onUpdate(next);
  };

  const handleSave = () => saveValue(experience);

  useSaveOnEditModeToggle(editModeEnabled, isEditing, handleSave);

  const handleKeyDown = (event: any) => {
    handleExpKeyDown(event, isEditing, experience, setExperience, saveValue)
  };

  const expProps: ICommonExperienceProps = {
    styles: styles,
    isEditing: isEditing,
    setter: setExperience,
    keyDown: () => {},
    exp: experience,
    forExport: forExport,
    isLast: isLast,
    editModeEnabled: editModeEnabled,
    saver: handleSave,
    editor: () => setIsEditing(true),
    deleter: onDelete
  }

  return (
    <EditableContent {...expProps}>
      <Content {...expProps}>
        <Header {...expProps}>
          <HeaderLine {...expProps}>
            <Title {...expProps}/>
            <Place {...expProps}/>
            <Dates {...expProps}/>
          </HeaderLine>
          <Topic {...expProps}/>
        </Header>
        <Description {...expProps}/>
      </Content>
    </EditableContent>
  );
}

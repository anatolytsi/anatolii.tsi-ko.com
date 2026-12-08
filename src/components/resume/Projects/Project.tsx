import { useState } from 'react';
import { useSaveOnEditModeToggle } from '../common/useSaveOnEditModeToggle';

import { Content, Dates, Description, EditableContent, Header, HeaderLine, Stack, Title, Website, Websites, handleExpKeyDown } from '../Experience';
import styles from './Project.module.scss';
import { ICommonExperienceProps, IExpWebsite, IExperience, IExperienceProps } from '../Experience/common';

export interface IProject extends IExperience {
  websites?: IExpWebsite[]
}

interface IProjectProps extends IExperienceProps {
    experience: IProject
    onUpdate: any
    onDelete: any
    editModeEnabled: boolean
    isLast: boolean
    forExport: boolean
    shortVersion?: boolean
}

export function Project({ experience: project, onUpdate, onDelete, editModeEnabled, isLast, forExport=false, shortVersion=false }: IProjectProps) {
  const [experience, setExperience] = useState<IProject>(project);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [compUpdated, setcompUpdated] = useState<boolean>(false);

  const handleSetExperience = (exp: IExperience) => {
    setExperience(exp);
    setcompUpdated(true);
  }

  const saveValue = (next: typeof experience) => {
    setIsEditing(false);
    setcompUpdated(false);
    onUpdate(next);
  };

  const handleSave = () => saveValue(experience);

  useSaveOnEditModeToggle(editModeEnabled, isEditing || compUpdated, handleSave);

  const handleKeyDown = (event: any) => {
    handleExpKeyDown(event, isEditing, experience, setExperience, saveValue)
  };

  const expProps: ICommonExperienceProps = {
    styles: styles,
    isEditing: isEditing,
    setter: handleSetExperience,
    keyDown: () => {},
    exp: experience,
    forExport: forExport,
    isLast: isLast,
    editModeEnabled: editModeEnabled,
    saver: handleSave,
    editor: () => setIsEditing(true),
    deleter: onDelete,
    shortVersion: shortVersion
  }

  if (shortVersion && expProps.exp && experience.websites) {
    expProps.exp!.titleLink = experience.websites[0]?.link;
  }

  return (
    <EditableContent {...expProps}>
      <Content {...expProps}>
        <Header {...expProps}>
          <HeaderLine {...expProps}>
            <div className={editModeEnabled ? `${styles.titleAndWebsites} ${styles.editing}` : styles.titleAndWebsites}>
              <Title {...expProps}/>
              {!shortVersion ? <Websites {...expProps}/> : <></>}
            </div>
            <Dates {...expProps}/>
          </HeaderLine>
          <Stack {...expProps}/>
        </Header>
        {shortVersion ? '':
          <Description {...expProps}/>
        }
      </Content>
    </EditableContent>
  );
}

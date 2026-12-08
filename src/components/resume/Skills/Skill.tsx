import { Icon } from "@/components/common/Icon";
import { useState } from "react";
import { useSaveOnEditModeToggle } from '@/components/resume/common/useSaveOnEditModeToggle';
import { faEye, faEyeSlash, faEdit, faSave, faTrash, faPlusCircle, faArrowUp, faArrowDown } from "@/components/common/icons";

import styles from './Skills.module.scss';
import { IResumeSectionComponent } from "../common";
import { IExperience } from "../Experience";

export interface ISkill {
    _id?: string
    title: string
    order: number
    isVisible: boolean
}

export interface ISimpleSkills extends IExperience {
    description: string
}

export interface ISkillProps {
    skillObj: ISkill
    onUpdate: any
    onDelete: any
    editModeEnabled: boolean
    isLast: boolean
} 

export interface ISkillsListProps extends IResumeSectionComponent {}

export interface IGenericSkillProps {
    skill: ISkill
    setSkill: any
    isEditing: boolean
    setIsEditing: any
    onUpdate: any
    onDelete: any
    editModeEnabled: boolean
    isLast: boolean
    styles: any
    mainClsName: string
    addInfoRenderer?: any
}

interface IAddSkillProps {
    editModeEnabled: boolean
    handleAddSkill: any
}

export const AddSkill = ({editModeEnabled, handleAddSkill}: IAddSkillProps) => {

    return (
        <>
        {editModeEnabled ?
            <button
                type='button'
                onClick={handleAddSkill}
                className={styles.skillAdd}
            >
                <Icon icon={faPlusCircle} />
            </button>
        : ''}
        </>
    )
};

export const GenericSkill = ({ skill, 
                               setSkill,
                               isEditing, 
                               setIsEditing, 
                               onUpdate, 
                               onDelete, 
                               editModeEnabled, 
                               isLast, 
                               styles, 
                               mainClsName, 
                               addInfoRenderer=() => {} }: IGenericSkillProps) => {
    const handleEdit = () => {
        setIsEditing(true);
    };

    const handleSave = () => {
        setIsEditing(false);
        onUpdate(skill);
    };

    useSaveOnEditModeToggle(editModeEnabled, isEditing, handleSave);

    const getSkillStyle = () => {
        let className = `${styles[mainClsName]} ${isLast ? styles.last : ''}`;
        className = `${className} ${skill.isVisible ? '' : styles.hidden}`
        return className;
    }

    const reorderSkill = (incrBy: number) => {
        let updatedSkill: ISkill = { ...skill, order: skill.order + incrBy };
        setSkill(updatedSkill);
        onUpdate(updatedSkill);
    };

    const renderControls = () => {
        if (editModeEnabled) {
            return (
                <div
                    className={styles.controls}
                >
                    {isEditing ? (
                        <button 
                            type="button" 
                            onClick={handleSave}
                            className={`${styles.editButton} ${styles.isEditing}`}
                        >
                            <Icon icon={faSave} />
                        </button>
                    ) : (
                        <>
                            <button
                                type='button'
                                onClick={() => setSkill({ ...skill, isVisible: !skill.isVisible })}
                                className={styles.visibilityButton}
                            >
                                {skill.isVisible ? 
                                    (
                                        <Icon icon={faEye} />
                                    ) : (
                                        <Icon icon={faEyeSlash} />
                                    )
                                }
                            </button>
                            <button 
                                type="button" 
                                onClick={() => reorderSkill(1)}
                                className={styles.editButton}
                            >
                                <Icon icon={faArrowUp} />
                            </button>
                            <button 
                                type="button" 
                                onClick={() => reorderSkill(-1)}
                                className={styles.editButton}
                            >
                                <Icon icon={faArrowDown} />
                            </button>
                            <button 
                                type="button" 
                                onClick={handleEdit}
                                className={styles.editButton}
                            >
                                <Icon icon={faEdit} />
                            </button>
                            <button 
                                type="button" 
                                onClick={() => onDelete(skill._id)}
                                className={styles.deleteButton}
                            >
                                <Icon icon={faTrash} />
                            </button>
                        </>
                    )}

                </div>
            );
        }
        return <></>;
    }

    return (
        <div
            className={getSkillStyle()}
        >
            <div
                className={styles.title}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e =>
                    setSkill({ ...skill, title: e.target.innerText })
                }
            >
                {skill.title}
            </div>
            {addInfoRenderer()}
            {renderControls()}
        </div>
    );
}

export const Skill = ({ skillObj, onUpdate, onDelete, editModeEnabled, isLast }: ISkillProps) => {
    const [skill, setSkill] = useState(skillObj);
    const [isEditing, setIsEditing] = useState(false);
    
    return (
        <GenericSkill
            skill={skill}
            setSkill={setSkill}
            isEditing={isEditing}
            setIsEditing={setIsEditing}
            onUpdate={onUpdate}
            onDelete={onDelete}
            editModeEnabled={editModeEnabled}
            isLast={isLast}
            styles={styles}
            mainClsName={'skill'}
        />
    );
};

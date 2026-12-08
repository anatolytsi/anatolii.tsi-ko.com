import { useState } from "react";
import { useSaveOnEditModeToggle } from '../common/useSaveOnEditModeToggle';
import { ISkillsListProps,  ISimpleSkills } from "./Skill";
import { faLaptopCode } from "@/components/common/icons";

import styles from './Skills.module.scss';
import { ICommonResumeSectionProps } from "../common";
import { compUpdate } from "../common/api-helpers";
import { Description } from "../Experience";
import { EditButton } from "../PersonalInfo/EditButton";
import { CommonSection } from "../common/Section";

export const SkillsSection = (props: ICommonResumeSectionProps) => {
    return (
        <CommonSection {...props} styles={styles} faIcon={faLaptopCode} sectionTitle={'Skills'}/>
    );
}

export const SkillsList = ({ data, editModeEnabled, sectionVisible, shortVersion=false }: ISkillsListProps) => {
    const [skills, setSkills] = useState<ISimpleSkills>(data);
    const [isEditing, setIsEditing] = useState(false);

    const handleEdit = () => {
        setIsEditing(true);
    };

    const handleSave = () => {
        setIsEditing(false);
        compUpdate('resume', 'skills', skills, skills._id, () => setSkills(skills));
    };

    useSaveOnEditModeToggle(editModeEnabled, isEditing, handleSave);

    return (
        <div className={`${styles.skillsList} ${sectionVisible ? '' : styles.sectionHidden} ${shortVersion ? styles.singlePage : ''}`}>
            <div className={editModeEnabled ? `${styles.skills} ${styles.editing}` : styles.skills}>
                <EditButton isEditing={isEditing} styles={styles} setSave={handleSave} setEdit={handleEdit} editModeEnabled={editModeEnabled}/>
                <Description styles={styles} isEditing={isEditing} forExport={true} exp={skills} setter={setSkills}/>
            </div>
        </div>
    );
};

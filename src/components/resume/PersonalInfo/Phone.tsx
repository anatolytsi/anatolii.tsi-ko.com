import { Icon } from "@/components/common/Icon";
import { IPersonalInfoCommonProps } from "./common"
import { faPhone } from "@/components/common/icons";

export const Phone = ({ personalInfo, styles, setter, keyDown, isEditing }: IPersonalInfoCommonProps) => {
    const isDisplayed = !!personalInfo?.phone || isEditing;
    return (
        <div className={isDisplayed ? styles.contactItem : ''}>
            {isDisplayed ? 
                <Icon icon={faPhone} />
            :<></>}
            <span
                id='phone'
                onKeyDown={keyDown}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e =>
                    setter({ ...personalInfo, phone: e.target.innerText })
                }
            >
                {personalInfo?.phone}
            </span>
        </div>
    );
}

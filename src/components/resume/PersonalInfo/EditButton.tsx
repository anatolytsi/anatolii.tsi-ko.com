import { Icon } from "@/components/common/Icon";
import { IPersonalInfoCommonProps } from "./common"
import { faSave, faEdit } from "@/components/common/icons";

export const EditButton = ({ styles, setSave, setEdit, isEditing, editModeEnabled }: IPersonalInfoCommonProps) => {
    if (editModeEnabled) {
      return (
        <div className={styles.controls}>
          <button 
              type="button" 
              onClick={isEditing ? setSave : setEdit}
              className={isEditing ? `${styles.editButton} ${styles.isEditing}` : styles.editButton}
          >
              {isEditing ? (
                  <Icon icon={faSave} />
              ) : (
                  <Icon icon={faEdit} />
              )}
          </button>
        </div>
      );
    }
    return <></>;
}

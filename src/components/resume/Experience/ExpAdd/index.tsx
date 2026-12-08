import { Icon } from "@/components/common/Icon";
import { faPlusCircle } from "@/components/common/icons";

interface IExpAddProps {
    editModeEnabled: boolean
    handleAddExperience: any
    styles: any
}

export const ExpAdd = ({editModeEnabled, handleAddExperience, styles}: IExpAddProps) => {

    return (
        <>
            {editModeEnabled ?
                <button
                    type='button'
                    onClick={handleAddExperience}
                    className={styles.addExperience}
                >
                    <Icon icon={faPlusCircle} size='lg' />
                </button>
            : ''}
        </>
    );
};

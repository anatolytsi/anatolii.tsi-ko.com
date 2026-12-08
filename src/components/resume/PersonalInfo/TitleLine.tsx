import { IPersonalInfoCommonProps } from "./common"

/**
 * Editor for the title line the v7 CV shows under the name ("Engineer · Company"). Shown only while editing: the PDF
 * exports keep their layout until Phase G.
 */
export const TitleLine = ({ personalInfo, styles, setter, keyDown, isEditing }: IPersonalInfoCommonProps) => {
    if (!isEditing) return <></>;
    const field = (key: 'title' | 'titleAt', label: string) => (
        <span>
            {label}:{' '}
            <span
                id={key}
                onKeyDown={keyDown}
                contentEditable
                suppressContentEditableWarning
                onBlur={e => setter({ ...personalInfo, [key]: e.target.innerText.trim() })}
            >
                {personalInfo?.[key]}
            </span>
        </span>
    );
    return (
        <p className={styles.titleLine}>
            {field('title', 'Title')} · {field('titleAt', 'at')}
        </p>
    );
}

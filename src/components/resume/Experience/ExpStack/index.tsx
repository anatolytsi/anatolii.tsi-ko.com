import React from 'react';
import { ICommonExperienceProps } from '../common';

/**
 * Editor for the stack line ("C / RTOS / CAN") that the v7 CV shows under the title. Shown only while the item is
 * edited: the PDF exports keep their layout until Phase G.
 */
export const ExpStack = ({ styles, setter, keyDown, exp, isEditing=false }: ICommonExperienceProps) => {
    if (!isEditing) return <></>;
    return (
        <div className={styles.topic}>
            Stack (A / B / C):{' '}
            <span
                id='stack'
                contentEditable
                onKeyDown={keyDown}
                onBlur={e => setter({...exp, stack: e.target.innerText.trim()})}
                suppressContentEditableWarning
            >
                {exp?.stack}
            </span>
        </div>
    );
}

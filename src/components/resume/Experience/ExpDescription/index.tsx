import { MarkdownEditor } from '../../common/MarkdownEditor';

import { ICommonExperienceProps } from '../common';
import { DescriptionClamp } from '../../common/DescriptionClamp';
import { SafeMarkdown } from '@/components/common/SafeMarkdown';


const MAIN_POINTS_PATTERN = /(\*\*[^\*]+\*\*)/g;
const LINKS_PATTERN = /\[([^\[]+)\]/;

export const ExpDescription = ({ styles,
                                 isEditing,
                                 keyDown=() => {},
                                 forExport,
                                 setter,
                                 exp,
                                 shortVersion=false }: ICommonExperienceProps) => {
    
    const getDescription = () => {
        const description = typeof exp?.description === 'string' ? exp.description : '';
        if (description && shortVersion) {
            let matches = [...description.matchAll(MAIN_POINTS_PATTERN)];
            let mainSkills: string[] = [];
            for (let arr of matches) {
                const [match, g1] = arr;
                let link = g1.match(LINKS_PATTERN)?.[1];
                if (link) {
                    link = `**${link}**`;
                }
                mainSkills.push(link || g1);
            }
            let output = `${matches.length ? 'Keywords: ': ''}${[...new Set(mainSkills)].join(', ')}`;
            if (typeof exp?.topic === 'string' && exp.topic)
            {
                output = `Topic: ${exp?.topic}\n\n${output}`
            }
            return output;
        }
        return description;
    }

    return (
        <div
            id='description'
            className={styles.description}
            contentEditable={isEditing}
            suppressContentEditableWarning
            onKeyDown={keyDown}
        >
            {isEditing ? 
                <MarkdownEditor
                    value={getDescription()}
                    onChange={value =>
                        setter({ ...exp, description: value })
                    }
                />
            :
                <SafeMarkdown>
                    {`${getDescription()}`}
                </SafeMarkdown>
            }
        </div>
    );
}

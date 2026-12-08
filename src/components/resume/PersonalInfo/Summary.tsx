import { Icon } from "@/components/common/Icon";
import dynamic from 'next/dynamic';
import { faListAlt } from "@/components/common/icons";
import { SafeMarkdown } from '@/components/common/SafeMarkdown';

import { IPersonalInfoCommonProps } from "./common"
import { DescriptionClamp } from '../common/DescriptionClamp';

const SimpleMDEEditor = dynamic(
    () => import('react-simplemde-editor'),
    {ssr: false}
);

export const Summary = ({ personalInfo, styles, setter, keyDown, isEditing, forExport }: IPersonalInfoCommonProps) => {
    return (
        <>
            <h2>
                <Icon icon={faListAlt} />
                Summary
            </h2>
            <div className={styles.summary} onKeyDown={keyDown}>
                {isEditing ? (
                <SimpleMDEEditor
                    value={personalInfo?.summary}
                    onChange={value =>
                        setter({ ...personalInfo, summary: value })
                    }
                />
                ) : (
                // <DescriptionClamp styles={styles} showClamp={!forExport}>
                    <SafeMarkdown>{`${personalInfo?.summary}`}</SafeMarkdown>
                // </DescriptionClamp>
                )}
            </div>
        </>
    );
}

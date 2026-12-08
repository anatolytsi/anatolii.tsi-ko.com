import { Icon } from "@/components/common/Icon";

import {
  faGlobe,
  faChain
} from "@/components/common/icons";
import type { IconDef } from "@/components/common/icons";
import { faGithub, faLinkedinIn } from "@/components/common/icons";

import { EWebsite, IPersonalInfoCommonProps } from "./common"


interface IExternalLinkProps {
    isEditing: boolean
    styles: any
    name: EWebsite
    link: string | undefined
    icon: IconDef
    updater: any
}

export const ExternalLink = ({ isEditing,
                               styles,
                               name,
                               link='',
                               icon,
                               updater }: IExternalLinkProps) => {
    if (isEditing) {
        return (
            <div className={styles.website}>
                {name}:
                <span
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e =>
                    updater(name, e.target.innerText)
                }
                >
                {link}
                </span>
            </div>
        );
    } else {
        if (link) {
            return (
                <a className={styles.extLink} href={link} aria-label={name}>
                <Icon icon={icon} />
                </a>
            );
        } else {
            return <></>;
        }
    }
}

export const ExternalLinks = ({ personalInfo, styles, isEditing, setter }: IPersonalInfoCommonProps) => {
    const anyWebsites = !!personalInfo?.websites?.[EWebsite.website] || !!personalInfo?.websites?.[EWebsite.github] || !!personalInfo?.websites?.[EWebsite.linkedin];
    const updateWebsite = ( name: EWebsite, link: string ) => {
        let websites = {...personalInfo?.websites, [name]: link};
        setter({...personalInfo, websites });
    }
    return (
        <div className={styles.contactItem}>
            <div className={styles.websites}>
                {anyWebsites || isEditing ? 
                    <Icon icon={faChain} />
                : <></>}
                <ExternalLink isEditing={isEditing} name={EWebsite.website} link={personalInfo?.websites?.[EWebsite.website]} icon={faGlobe} updater={updateWebsite} styles={styles}/>
                <ExternalLink isEditing={isEditing} name={EWebsite.github} link={personalInfo?.websites?.[EWebsite.github]} icon={faGithub} updater={updateWebsite} styles={styles}/>
                <ExternalLink isEditing={isEditing} name={EWebsite.linkedin} link={personalInfo?.websites?.[EWebsite.linkedin]} icon={faLinkedinIn} updater={updateWebsite} styles={styles}/>
            </div>
        </div>
    );
}

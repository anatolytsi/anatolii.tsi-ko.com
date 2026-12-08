import classNames from 'classnames';
import type { IconDef } from './icons';

export type { IconDef } from './icons';

interface IconProps {
    icon: IconDef;
    size?: 'xs' | 'lg' | 'xl';
    className?: string;
    /** Accessible name. Without it the icon is decorative and hidden from assistive technology. */
    title?: string;
}

/** Inline SVG icon; same markup and classes as the Font Awesome React component it replaces. */
export function Icon({ icon, size, className, title }: IconProps) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox={`0 0 ${icon.width} ${icon.height}`}
            className={classNames('svg-inline--fa', `fa-${icon.name}`, size && `fa-${size}`, className)}
            focusable="false"
            {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
        >
            {title && <title>{title}</title>}
            <path fill="currentColor" d={icon.path} />
        </svg>
    );
}

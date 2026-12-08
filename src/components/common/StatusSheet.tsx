import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icon } from '@/components/common/Icon';
import type { IconDef } from '@/components/common/icons';
import cv from '@/components/cv/Cv.module.scss';
import s from './StatusSheet.module.scss';

export type StatusLink = { href: string; label: string; icon: IconDef };

/** 404, 500 and "unavailable" pages (reviews/v7/e4 mockup): the CV sheet with a plain status line, h1, lede, links. */
export function StatusSheet({ meta, title, children, links = [], narrow = false }: {
  /** Plain text above the heading, such as "Error 404". */
  meta?: string;
  title: string;
  /** The lede. */
  children: ReactNode;
  links?: StatusLink[];
  narrow?: boolean;
}) {
  return (
    <div className={`${cv.sheet} ${narrow ? s.narrow : ''}`}>
      {meta && <p className={`${cv.meta} ${s.meta}`}>{meta}</p>}
      <h1 className={s.h1}>{title}</h1>
      <p className={s.lede}>{children}</p>
      {links.length > 0 && (
        <p className={`${cv.lnk} ${s.links}`}>
          {links.map((l) => <Link key={l.href} href={l.href}><Icon icon={l.icon} className={cv.i} />{l.label}</Link>)}
        </p>
      )}
    </div>
  );
}

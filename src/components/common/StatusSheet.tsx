import Link from 'next/link';
import type { ReactNode } from 'react';

import s from './StatusSheet.module.scss';
import ui from './ui.module.scss';

export type StatusLink = { href: string; label: string };

/** 404, 500 and "unavailable" pages: a plain status line, h1, lede, links. */
export function StatusSheet({ meta, title, children, links = [] }: {
  /** Plain text above the heading, such as "Error 404". */
  meta?: string;
  title: string;
  /** The lede. */
  children: ReactNode;
  links?: StatusLink[];
}) {
  return (
    <div className={s.page}>
      {meta && <p className={s.meta}>{meta}</p>}
      <h1>{title}</h1>
      <p className={s.lede}>{children}</p>
      {links.length > 0 && (
        <p className={`${ui.actions} ${s.links}`}>
          {links.map((l) => <Link key={l.href} className={ui.link} href={l.href}>{l.label}</Link>)}
        </p>
      )}
    </div>
  );
}

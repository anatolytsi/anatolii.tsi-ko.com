import Link from 'next/link';

import { Icon } from '@/components/common/Icon';
import { faDownload, faEnvelope, faGithub, faLinkedin, type IconDef } from '@/components/common/icons';
import { safeLink } from '@/components/common/SafeMarkdown';
import cv from '@/components/cv/Cv.module.scss';
import type { IResumeProps } from '@/lib/cv-types';
import { SEP } from '@/lib/cv-format';
import { imageSrcSet } from '@/lib/image-variants';
import { BEYOND_WORK, INTRO, ROLE_FALLBACK, WORK_ON } from '@/content/home';

import s from './Home.module.scss';

/**
 * Home: the first impression, short on purpose (the full CV is on /resume). Who and what, one clear download,
 * contact, what I work on, a human side, and the way on to the CV.
 */
export function HomePage({ data }: { data: IResumeProps }) {
  const info = data.personalInfo;
  const fullName = info?.fullName?.trim() || 'Anatolii Tsirkunenko';
  const photo = typeof info?.photoSrc === 'string' && info.photoSrc ? info.photoSrc : null;
  const srcSet = imageSrcSet(photo);
  const role = info?.title?.trim()
    ? <>{info.title.trim()}{info.titleAt?.trim() && <span className={cv.at}>{SEP}{info.titleAt.trim()}</span>}</>
    : ROLE_FALLBACK;
  const links: [IconDef, string, string | undefined][] = [
    [faEnvelope, 'Email', info?.email ? `mailto:${info.email}` : undefined],
    [faLinkedin, 'LinkedIn', info?.websites?.LinkedIn],
    [faGithub, 'GitHub', info?.websites?.GitHub],
  ];
  const interests = [...(data.hobbies ?? [])].filter((h) => h.isVisible !== false)
    .sort((a, b) => b.order - a.order).map((h) => h.title);
  return (
    <div className={cv.sheet}>
      <section className={`${s.intro} ${photo ? '' : s.noPhoto}`}>
        {photo && (
          <img className={s.photo} src={photo} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 80px, 152px'}
               width={152} height={152} alt={`Portrait of ${fullName}`} />
        )}
        <h1>Hi, I&apos;m {fullName.split(/\s+/)[0]}.</h1>
        <p className={`${cv.title} ${s.ttl}`}>{role}</p>
        <p className={s.lede}>{INTRO}</p>
        <div className={s.actions}>
          <p className={cv.btns}>
            <a className={`${cv.btn} ${cv.btnMain}`} href="/resume.pdf"><Icon icon={faDownload} className={cv.i} />Download CV (PDF)</a>
            <Link className={cv.btn} href="/resume">View CV</Link>
          </p>
          <p className={`${cv.lnk} ${s.links}`}>
            {links.filter(([, , href]) => safeLink(href)).map(([icon, label, href]) => (
              <a key={label} href={safeLink(href)!} rel="noopener noreferrer"><Icon icon={icon} className={cv.i} />{label}</a>
            ))}
          </p>
        </div>
      </section>
      <section className={`${cv.s} ${s.wk}`}>
        <h2>What I work on</h2>
        <ul className={s.work}>
          {WORK_ON.map((item) => (
            <li key={item.title}>
              <h3><Icon icon={item.icon} className={cv.i} />{item.title}</h3>
              <p>{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className={`${cv.s} ${s.beyond}`}>
        <h2>Beyond work</h2>
        <p>{BEYOND_WORK}</p>
        {interests.length > 0 && <p className={s.interests}>{interests.join(SEP)}</p>}
      </section>
      <p className={s.more}>The full story, with dates and details, is in the <Link href="/resume">CV</Link>.</p>
    </div>
  );
}

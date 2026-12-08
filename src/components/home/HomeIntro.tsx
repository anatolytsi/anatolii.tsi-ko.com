import { Icon } from '@/components/common/Icon';
import { faDownload, faEnvelope, faGithub, faLinkedin, type IconDef } from '@/components/common/icons';
import { safeLink } from '@/components/common/SafeMarkdown';
import cv from '@/components/cv/Cv.module.scss';
import { PdfLinks } from '@/components/cv/CvSheet';
import type { IResumeProps } from '@/components/resume/common';
import { SEP } from '@/lib/cv-format';
import { imageSrcSet } from '@/lib/image-variants';
import { INTRO, WORK_ON } from '@/content/home';

import s from './Home.module.scss';

/** Home, on the same sheet as the one-page CV below it: who, what, how to reach, then the CV heading. */
export function HomeIntro({ info }: { info?: IResumeProps['personalInfo'] }) {
  const fullName = info?.fullName?.trim() || 'Anatolii Tsirkunenko';
  const photo = typeof info?.photoSrc === 'string' && info.photoSrc ? info.photoSrc : null;
  const srcSet = imageSrcSet(photo);
  const links: [IconDef, string, string | undefined][] = [
    [faEnvelope, 'Email', info?.email ? `mailto:${info.email}` : undefined],
    [faLinkedin, 'LinkedIn', info?.websites?.LinkedIn],
    [faGithub, 'GitHub', info?.websites?.GitHub],
  ];
  return (
    <>
      <section className={s.intro}>
        <div className={s.it}>
          <h1>Hi, I&apos;m {fullName.split(/\s+/)[0]}.</h1>
          {info?.title?.trim() && (
            <p className={`${cv.title} ${s.ttl}`}>
              {info.title.trim()}
              {info.titleAt?.trim() && <span className={cv.at}>{SEP}{info.titleAt.trim()}</span>}
            </p>
          )}
          <p className={s.lede}>{INTRO}</p>
          <p className={`${cv.lnk} ${s.links}`}>
            {links.filter(([, , href]) => safeLink(href)).map(([icon, label, href]) => (
              <a key={label} href={safeLink(href)!} rel="noopener noreferrer"><Icon icon={icon} className={cv.i} />{label}</a>
            ))}
            <a href="/resume.pdf"><Icon icon={faDownload} className={cv.i} />CV (PDF)</a>
          </p>
        </div>
        {photo && (
          <img className={s.photo} src={photo} srcSet={srcSet} sizes={srcSet && '152px'} width={152} height={152}
               alt={`Portrait of ${fullName}`} />
        )}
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
      <div className={s.cvhead}>
        <h2>Curriculum vitae</h2>
        <PdfLinks />
      </div>
    </>
  );
}

import type { ReactNode } from 'react';
import Link from 'next/link';

import { Icon } from '@/components/common/Icon';
import { faArrowUpRightFromSquare, faBolt, faCode, faDownload, faEnvelope, faGithub, faLinkedin, faMicrochip, faTowerCell, type IconDef } from '@/components/common/icons';
import { safeLink } from '@/components/common/SafeMarkdown';
import { RoleLine } from '@/components/cv/CvSheet';
import { ROLE_FALLBACK, type HomeCard, type HomeContent, type HomeIconKey } from '@/content/home';
import { yearRange } from '@/lib/cv-format';
import type { IResumeProps } from '@/lib/cv-types';
import { homeExperience } from '@/lib/home-experience';
import { imageSrcSet } from '@/lib/image-variants';

import s from './Home.module.scss';

const ICONS: Record<HomeIconKey, IconDef> = { code: faCode, microchip: faMicrochip, tower: faTowerCell, bolt: faBolt };

/** The admin editor's hooks (src/components/admin/AdminHome.tsx): each wraps or adds to what visitors see. */
export type HomeEdit = {
  block: (kind: 'intro' | 'beyond' | 'contact', view: ReactNode) => ReactNode;
  card: (card: HomeCard, view: ReactNode) => ReactNode;
  cardAdd: () => ReactNode;
};

/** An uploaded image, with its smaller variants where it has them; nothing when there is none. */
const photoImage = (src: string, className: string, sizes: string, width: number, height: number) => {
  if (!src) return null;
  const srcSet = imageSrcSet(src);
  return (
    <img className={className} src={src} srcSet={srcSet} sizes={srcSet && sizes} width={width} height={height}
         loading="lazy" alt="" />
  );
};

const webLink = (value: string): string | null => {
  const link = safeLink(value);
  return link && /^https?:\/\//i.test(link) ? link : null;
};

/**
 * Home: who and what with one clear download, areas of work, the latest jobs, a human side and contact. The full CV
 * is on /resume. `now` is the server's clock, so server and browser pick the same jobs.
 */
export function HomePage({ data, now, content, edit }: {
  data: IResumeProps; now: number; content: HomeContent; edit?: HomeEdit;
}) {
  const info = data.personalInfo;
  const fullName = info?.fullName?.trim() || 'Anatolii Tsirkunenko';
  const photo = typeof info?.photoSrc === 'string' && info.photoSrc ? info.photoSrc : null;
  const srcSet = imageSrcSet(photo);

  const { title, at } = info?.title?.trim()
    ? { title: info.title.trim(), at: info.titleAt?.trim() }
    : ROLE_FALLBACK;
  const city = info?.address?.split(',')[0].trim();
  const hasCity = !city || `${title} ${at ?? ''}`.toLowerCase().includes(city.toLowerCase());
  const place = hasCity ? at : [at, city].filter(Boolean).join(' · ');

  const email = info?.email ? safeLink(`mailto:${info.email}`) : null;
  const links = ([
    [faLinkedin, 'LinkedIn', info?.websites?.LinkedIn],
    [faGithub, 'GitHub', info?.websites?.GitHub],
  ] as const).flatMap(([icon, label, value]) => {
    const href = safeLink(value);
    return href ? [{ icon, label, href }] : [];
  });
  const profiles = links.length > 0 && (
    <p className={s.icons}>
      {links.map(({ icon, label, href }) => (
        <a key={label} href={href} rel="noopener noreferrer"><Icon icon={icon} className={s.i} />{label}</a>
      ))}
    </p>
  );
  const emailButton = (className: string) => email && (
    <a className={className} href={email}><Icon icon={faEnvelope} className={s.i} />Email me</a>
  );
  const jobs = homeExperience(data, now);
  // The admin's content holds hidden cards too: outside the editor the page shows what visitors see.
  const cards = edit ? content.cards : content.cards.filter((card) => card.isVisible);
  const block = (kind: Parameters<HomeEdit['block']>[0], view: ReactNode) => (edit ? edit.block(kind, view) : view);

  return (
    <div className={s.page}>
      <section className={`${s.hero} ${photo ? '' : s.noPhoto}`}>
        {photo && (
          <img className={s.photo} src={photo} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 160px, 280px'}
               width={280} height={340} alt={`Portrait of ${fullName}`} />
        )}
        <div>
          <h1>Hi, I&apos;m {fullName.split(/\s+/)[0]}.</h1>
          <p className={s.role}><RoleLine title={title} at={place} /></p>
          {block('intro', (
            <>
              {content.intro.trim() && <p className={s.lede}>{content.intro}</p>}
              {content.techLine.trim() && <p className={s.tech}>{content.techLine}</p>}
            </>
          ))}
          <div className={s.btns}>
            <a className={`${s.btn} ${s.main}`} href="/resume.pdf"><Icon icon={faDownload} className={s.i} />Download CV (PDF)</a>
            <Link className={s.btn} href="/resume">View CV</Link>
            {emailButton(s.btn)}
          </div>
          {profiles}
        </div>
      </section>
      {(edit || cards.length > 0) && (
        <section className={s.sec}>
          <h2>What I work on</h2>
          <ul className={s.cards}>
            {cards.map((card) => {
              const href = webLink(card.link);
              const view = (
                <>
                  {photoImage(card.photoSrc, s.cardPhoto, '(max-width: 760px) 100vw, 330px', 330, 186)}
                  <span className={s.badge}><Icon icon={ICONS[card.icon]} className={s.i} /></span>
                  <div className={s.body}>
                    <h3>{card.title}</h3>
                    <p>{card.text}</p>
                    {href && card.linkLabel.trim() && (
                      <a className={s.more} href={href} rel="noopener noreferrer">
                        {card.linkLabel}<Icon icon={faArrowUpRightFromSquare} className={s.i} />
                      </a>
                    )}
                  </div>
                </>
              );
              return <li key={card._id ?? card.title}>{edit ? edit.card(card, view) : view}</li>;
            })}
          </ul>
          {edit?.cardAdd()}
        </section>
      )}
      {jobs.length > 0 && (
        <section className={s.sec}>
          <div className={s.secHead}>
            <h2>Experience</h2>
            <Link className={s.full} href="/resume">Full CV <span aria-hidden="true">→</span></Link>
          </div>
          <ol className={s.timeline}>
            {jobs.map((job) => (
              <li key={String(job._id ?? `${job.place}-${job.title}-${job.startDate}`)}>
                <span className={s.years}>{yearRange(job.startDate!, job.endDate)}</span>
                <span className={s.what}><b>{job.title}</b><span>{job.place}</span></span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {(edit || content.beyondWork.trim() || content.beyondPhoto) && (
        <section className={s.sec}>
          <h2>Beyond work</h2>
          {block('beyond', (
            <>
              {content.beyondWork.trim() && <p className={s.prose}>{content.beyondWork}</p>}
              {photoImage(content.beyondPhoto, s.beyondPhoto, '(max-width: 760px) 100vw, 480px', 480, 320)}
            </>
          ))}
        </section>
      )}
      {(edit || email || profiles) && (
        <section className={s.contact} aria-label="Contact">
          {(edit || email) && (
            <div>
              {block('contact', (
                <>
                  {content.contactLine.trim() && <p className={s.line}>{content.contactLine}</p>}
                  {email && <p className={s.addr}>{info.email}</p>}
                </>
              ))}
            </div>
          )}
          <div className={s.act}>
            {emailButton(`${s.btn} ${s.main}`)}
            {profiles}
          </div>
        </section>
      )}
    </div>
  );
}

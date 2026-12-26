import type { ReactNode } from 'react';
import Link from 'next/link';

import { safeLink } from '@/components/common/SafeMarkdown';
import ui from '@/components/common/ui.module.scss';
import { ROLE_FALLBACK, type HomeCard, type HomeContent } from '@/content/home';
import { currentRole } from '@/lib/current-role';
import type { IResumeProps } from '@/lib/cv-types';
import { imageSrcSet } from '@/lib/image-variants';

import s from './Home.module.scss';

/** The admin editor's hooks (src/components/admin/AdminHome.tsx): each wraps or adds to what visitors see. */
export type HomeEdit = {
  block: (kind: 'intro' | 'also' | 'beyond' | 'contact', view: ReactNode) => ReactNode;
  card: (card: HomeCard, view: ReactNode) => ReactNode;
  cardAdd: () => ReactNode;
};

/** An uploaded image, with its smaller variants where it has them; nothing when there is none. */
const photoImage = (src: string) => {
  if (!src) return null;
  const srcSet = imageSrcSet(src);
  return (
    <img className={s.image} src={src} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 100vw, 640px'} width={640} height={427}
         loading="lazy" alt="" />
  );
};

const webLink = (value: string): string | null => {
  const link = safeLink(value);
  return link && /^https?:\/\//i.test(link) ? link : null;
};

/**
 * Home: who, what now, and one list of the things his code has run in. Jobs, dates and stacks are on /resume.
 * The name is the h1, as on the CV; the headline is a sentence, set large.
 */
export function HomePage({ data, content, now, edit }: {
  data: IResumeProps; content: HomeContent;
  /** The server's clock, which decides the current job. */
  now: number;
  edit?: HomeEdit;
}) {
  const info = data.personalInfo;
  const fullName = info?.fullName?.trim() || 'Anatolii Tsirkunenko';
  const photo = typeof info?.photoSrc === 'string' && info.photoSrc ? info.photoSrc : null;
  const srcSet = imageSrcSet(photo);

  const { title, at } = currentRole(data, now) ?? ROLE_FALLBACK;
  const city = info?.address?.split(',')[0].trim();
  const role = at ? `${title} at ${at}` : title;
  const place = [at && `at ${at}`, city && !role.toLowerCase().includes(city.toLowerCase()) && city].filter(Boolean).join(', ');
  // Beside the photo on a phone the line wraps: before the place, not inside it.
  const line = place ? `${title}${at ? ' ' : ', '}${place.replace(/ /g, '\u00a0')}` : title;

  const email = info?.email ? safeLink(`mailto:${info.email}`) : null;
  const links = ([['LinkedIn', info?.websites?.LinkedIn], ['GitHub', info?.websites?.GitHub]] as const)
    .flatMap(([label, value]) => {
      const href = safeLink(value);
      return href ? [{ label, href }] : [];
    });
  // The admin's content holds hidden cards too: outside the editor the page shows what visitors see.
  const cards = edit ? content.cards : content.cards.filter((card) => card.isVisible);
  const block = (kind: Parameters<HomeEdit['block']>[0], view: ReactNode) => (edit ? edit.block(kind, view) : view);

  return (
    <div className={s.page}>
      <section className={`${s.hero} ${photo ? '' : s.noPhoto}`}>
        <div className={s.intro}>
          <div className={s.who}>
            <h1>{fullName}</h1>
            <p className={s.role}>{line}</p>
          </div>
          {block('intro', (
            <>
              {content.headline.trim() && <p className={s.headline}>{content.headline}</p>}
              {content.intro.trim() && <p className={s.lede}>{content.intro}</p>}
              {content.techLine.trim() && <p className={s.tech}>{content.techLine}</p>}
            </>
          ))}
          <p className={`${ui.actions} ${s.actions}`}>
            <a className={ui.btn} href="/resume.pdf">Download CV (PDF)</a>
            <Link className={ui.link} href="/resume">Read it here</Link>
          </p>
        </div>
        {photo && (
          <div className={s.portrait}>
            <img src={photo} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 140px, 312px'}
                 width={312} height={390} alt={`Portrait of ${fullName}`} />
          </div>
        )}
      </section>
      {(edit || cards.length > 0) && (
        <section className={s.sec}>
          <h2>Where my software runs</h2>
          <ul className={s.rows}>
            {cards.map((card) => {
              const href = webLink(card.link);
              const view = (
                <div className={s.row}>
                  <div>
                    <h3>{card.title}</h3>
                    {card.place.trim() && <p className={s.place}>{card.place}</p>}
                  </div>
                  <div className={s.text}>
                    {card.text.trim() && <p>{card.text}</p>}
                    {href && card.linkLabel.trim() && <a className={ui.link} href={href} rel="noopener noreferrer">{card.linkLabel}</a>}
                    {photoImage(card.photoSrc)}
                  </div>
                </div>
              );
              return <li key={card._id ?? card.title}>{edit ? edit.card(card, view) : view}</li>;
            })}
          </ul>
          {edit?.cardAdd()}
          <div className={s.also}>
            {block('also', content.alsoLine.trim() ? <p>{content.alsoLine}</p> : null)}
            <Link className={ui.link} href="/resume">Everything else is in the CV</Link>
          </div>
        </section>
      )}
      {(edit || content.beyondWork.trim() || content.beyondPhoto) && (
        <section className={`${s.sec} ${s.row} ${s.ruled}`}>
          <h2>Away from work</h2>
          <div className={s.text}>
            {block('beyond', (
              <>
                {content.beyondWork.trim() && <p>{content.beyondWork}</p>}
                {photoImage(content.beyondPhoto)}
              </>
            ))}
          </div>
        </section>
      )}
      {(edit || email || links.length > 0) && (
        <section className={`${s.row} ${s.ruled} ${s.contact}`}>
          <h2>Contact</h2>
          <div className={s.text}>
            {block('contact', content.contactLine.trim() ? <p>{content.contactLine}</p> : null)}
            {email && <a className={s.address} href={email}>{info.email}</a>}
            {links.length > 0 && (
              <p className={ui.actions}>
                {links.map(({ label, href }) => <a key={label} className={ui.link} href={href} rel="noopener noreferrer">{label}</a>)}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

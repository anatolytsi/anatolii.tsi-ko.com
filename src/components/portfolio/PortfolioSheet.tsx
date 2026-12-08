import Link from 'next/link';
import { Fragment } from 'react';

import { Icon } from '@/components/common/Icon';
import {
  faDownload, faGithub, faGlobe, faGraduationCap, faHome, faListAlt, faMicroscope, faPlusCircle, faRulerCombined, faSuitcase, type IconDef,
} from '@/components/common/icons';
import { safeImage, safeLink } from '@/components/common/SafeMarkdown';
import { A, Body, Stack } from '@/components/cv/CvSheet';
import cv from '@/components/cv/Cv.module.scss';
import type { IPortfolioExperience } from '@/components/portfolio/PortfolioExperience';
import { SEP, countProjects, splitFigure, stackItems, yearRange } from '@/lib/cv-format';
import { imageSrcSet } from '@/lib/image-variants';

import p from './Portfolio.module.scss';

/**
 * The v7 portfolio (reviews/v7/e4 mockup), read-only: visitors, and the admin outside edit mode. Each project is a CV
 * entry with a longer write-up; the first image of the write-up becomes the figure beside the text.
 */

const ICONS: Record<NonNullable<IPortfolioExperience['kind']>, IconDef> = {
  job: faSuitcase,
  education: faGraduationCap,
  internship: faMicroscope,
  project: faRulerCombined,
};

/** What a visitor sees (the admin's data also holds hidden, future and unwritten entries), newest first. */
export const publicProjects = (items: IPortfolioExperience[], now: number): IPortfolioExperience[] =>
  items
    .filter(({ description, experience: e }) =>
      description?.trim() && e.isVisible !== false && (!e.startDate || e.startDate < now))
    .sort(({ experience: a }, { experience: b }) =>
      (b.endDate || Infinity) - (a.endDate || Infinity) || (b.startDate ?? 0) - (a.startDate ?? 0));

const anchor = (item: IPortfolioExperience, i: number) => `p-${item.experience._id ?? i}`;

const years = (item: IPortfolioExperience) =>
  item.experience.startDate ? yearRange(item.experience.startDate, item.experience.endDate) : null;

function Project({ item, id }: { item: IPortfolioExperience; id: string }) {
  const exp = item.experience;
  const { figure, text } = splitFigure(item.description);
  const src = figure && safeImage(figure.src);
  const srcSet = imageSrcSet(src);
  const links = (exp.websites ?? []).filter((w) => w.name && safeLink(w.link));
  const when = years(item);
  const org = [
    exp.place && <A key="o" href={exp.placeLink} quiet>{exp.place}</A>,
    exp.placeLocation && <Fragment key="l">{exp.placeLocation}</Fragment>,
  ].filter(Boolean);
  const kind = org.length || exp.workType ? (
    <p className={p.kind}>
      {org.map((part, i) => <Fragment key={i}>{i > 0 && ', '}{part}</Fragment>)}
      {exp.workType && `${org.length ? SEP : ''}${exp.workType}`}
    </p>
  ) : null;
  return (
    <article className={`${cv.s} ${p.pj}`} id={id}>
      <h2>
        <Icon icon={ICONS[item.kind ?? 'project']} className={cv.i} />
        <span>{exp.title}</span>
        {when && <span className={p.tm}>{when}</span>}
      </h2>
      {kind}
      <Stack stack={exp.stack} />
      <div className={src ? p.pb : undefined}>
        <div className={p.txt}>
          <Body markdown={text} />
          {links.length > 0 && (
            <p className={`${cv.lnk} ${p.links}`}>
              {links.map((w, j) => (
                <A key={j} href={w.link}><Icon icon={/^https:\/\/(www\.)?github\.com\//i.test(w.link) ? faGithub : faGlobe} className={cv.i} />{w.name}</A>
              ))}
            </p>
          )}
        </div>
        {src && (
          <figure className={p.fig}>
            <img src={src} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 100vw, 340px'} alt={figure.alt} />
            {figure.alt && <figcaption>{figure.alt}</figcaption>}
          </figure>
        )}
      </div>
    </article>
  );
}

function Index({ items }: { items: IPortfolioExperience[] }) {
  return (
    <ul className={p.idx}>
      {items.map((item, i) => {
        const stack = stackItems(item.experience.stack).join(' / ');
        return (
          <li key={anchor(item, i)}>
            <span>
              <a className={cv.q} href={`#${anchor(item, i)}`}><b>{item.experience.title}</b></a>
              {item.experience.place && <span className={p.muted}>{SEP}{item.experience.place}</span>}
            </span>
            <span className={`${p.muted} ${p.st}`}>{stack}</span>
            <span className={p.tm}>{years(item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The strip above the sheet, as on the CV page. */
export function PortfolioTop() {
  return (
    <div className={cv.cvtop}>
      <p className={cv.pt}>Portfolio</p>
      <p className={cv.lnk}><a href="/portfolio.pdf"><Icon icon={faDownload} className={cv.i} />Portfolio (PDF)</a></p>
    </div>
  );
}

export function PortfolioSheet({ items, now, onAdd }: {
  items: IPortfolioExperience[];
  now: number;
  /** Admin only: starts editing from the empty page. */
  onAdd?: () => void;
}) {
  const projects = publicProjects(items, now);

  if (!projects.length) {
    return (
      <div className={cv.sheet}>
        <h1 className={p.h1}>Portfolio</h1>
        <div className={p.empty}>
          {onAdd ? (
            <>
              <p>No projects yet. A project is a CV entry (job or project) with a longer write-up and images.</p>
              <p><button type="button" className={p.add} onClick={onAdd}><Icon icon={faPlusCircle} className={cv.i} />Add a project</button></p>
            </>
          ) : (
            <>
              <p>No projects are written up here yet. The CV lists them in short.</p>
              <p className={cv.lnk}>
                <Link href="/resume"><Icon icon={faListAlt} className={cv.i} />The CV</Link>
                <Link href="/"><Icon icon={faHome} className={cv.i} />Home</Link>
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const one = projects.length === 1;
  const lede = `${countProjects(projects.length)} in more depth than the CV: what was built, how, and where the code is.`;
  return (
    <div className={cv.sheet}>
      <h1 className={p.h1}>Selected project{one ? '' : 's'}</h1>
      <p className={p.lede}>{lede}</p>
      {!one && <Index items={projects} />}
      {projects.map((item, i) => <Project key={anchor(item, i)} item={item} id={anchor(item, i)} />)}
    </div>
  );
}

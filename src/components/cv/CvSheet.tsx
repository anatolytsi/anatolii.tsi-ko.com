import React, { Fragment, type ReactNode } from 'react';

import { Icon } from '@/components/common/Icon';
import {
  faAward, faBookOpen, faEnvelope, faGithub, faGraduationCap, faLaptopCode, faLinkedin, faListAlt,
  faLocationDot, faMagic, faMicroscope, faPhone, faRulerCombined, faSuitcase, type IconDef,
} from '@/components/common/icons';
import { SafeMarkdown, safeLink } from '@/components/common/SafeMarkdown';
import ui from '@/components/common/ui.module.scss';
import type { IResumeProps } from '@/lib/cv-types';
import type { IExperience } from '@/lib/cv-types';
import {
  SEP, NBSP, dateRange, newestFirst, duration, groupCertifications, limitBullets, monthYear, skillRows, stackItems, yearRange,
} from '@/lib/cv-format';
import { appliedFit, fitSteps } from '@/lib/cv-fit';
import { currentRole, type Role } from '@/lib/current-role';
import { imageSrcSet } from '@/lib/image-variants';

import s from './Cv.module.scss';

/**
 * The v7 CV sheet (reviews/ui-design.md §3-4), read-only. Visitors see it; the admin sees it outside edit mode.
 * The admin editor (src/components/admin) wraps it in edit mode; the PDFs print it (src/lib/page-exports.tsx).
 */

type Section = { name: string; isVisible: boolean; order: number };

/**
 * The admin editor's hooks (src/components/admin/CvEditor.tsx). With them the sheet shows every section and entry,
 * hidden and future ones included, and the editor adds its tools and forms around them. Visitors never load it.
 */
export interface SheetEdit {
  entry(collection: string, record: IExperience, view: ReactNode): ReactNode;
  sectionTools(name: string): ReactNode;
  sectionAdd(name: string): ReactNode;
  isSectionHidden(name: string): boolean;
  block(kind: 'header' | 'skills' | 'hobbies', view: ReactNode): ReactNode;
}

/** `label`: an accessible name for links whose text repeats ("GitHub"); it must start with that text. */
export const A = ({ href, quiet, label, children }: { href?: string; quiet?: boolean; label?: string; children: ReactNode }) => {
  const safe = safeLink(href);
  if (!safe) return <>{children}</>;
  return <a href={safe} className={quiet ? s.q : undefined} aria-label={label} rel="noopener noreferrer">{children}</a>;
};

const visible = <T extends { isVisible?: boolean }>(items: T[] | undefined): T[] =>
  (items ?? []).filter((item) => item.isVisible !== false);

const byRecency = <T extends IExperience>(items: T[]): T[] => [...items].sort(newestFirst);

function CvSection({ icon, title, children, className, name, edit }: {
  icon: IconDef; title: string; children: ReactNode; className?: string; name?: string; edit?: SheetEdit;
}) {
  const hidden = !!(edit && name && edit.isSectionHidden(name));
  return (
    <section className={[s.s, className, hidden && s.hid].filter(Boolean).join(' ')}>
      <h2>
        <Icon icon={icon} className={s.i} />{title}
        {hidden && <span className={s.htag}>Hidden from visitors</span>}
        {edit && name && edit.sectionTools(name)}
      </h2>
      {children}
      {edit && name && edit.sectionAdd(name)}
    </section>
  );
}

const wrap = (edit: SheetEdit | undefined, collection: string, record: IExperience, view: ReactNode) =>
  edit ? <Fragment key={record._id}>{edit.entry(collection, record, view)}</Fragment> : view;

/** "Org, City": short names never wrap; the city is hidden where the column is narrow. */
function Org({ name, link, location }: { name?: string; link?: string; location?: string }) {
  if (!name) return null;
  return (
    <span className={s.org}>
      {SEP}<span className={name.length <= 24 ? s.nw : undefined}><A href={link} quiet>{name}</A></span>
      {location && <span className={s.loc}>, {location}</span>}
    </span>
  );
}

export function Stack({ stack }: { stack?: string }) {
  const items = stackItems(stack);
  if (!items.length) return null;
  return (
    <p className={s.stack}>
      {items.map((item, i) => (
        <Fragment key={i}>{i > 0 && `${NBSP}/ `}<b>{item.replaceAll(' ', NBSP)}</b></Fragment>
      ))}
    </p>
  );
}

/** One shape for every entry: line 1 = title · org, dates right; line 2 = grade or stack; then bullets or text. */
function Entry({ title, when, sub, stack, body }: {
  title: ReactNode; when: ReactNode; sub?: ReactNode; stack?: string; body?: ReactNode;
}) {
  return (
    <article className={s.e}>
      <div className={s.eh}>
        <h3>{title}</h3>
        {when}
      </div>
      {sub && <p className={s.sub}>{sub}</p>}
      <Stack stack={stack} />
      {body}
    </article>
  );
}

function When({ range, dur }: { range: string; dur?: string }) {
  return (
    <p className={s.when}>
      {dur && <span className={s.dur}>{dur}</span>}
      <span className={s.tm}>{range}</span>
    </p>
  );
}

export const Body = ({ markdown }: { markdown?: string }) =>
  markdown?.trim() ? <div className={s.body}><SafeMarkdown>{markdown}</SafeMarkdown></div> : null;

/** How many bullets an entry keeps (the one-page PDF trims the oldest entries); undefined: all. */
type Limit = (item: IExperience) => number | undefined;
const limited = (item: IExperience, limit?: Limit) => {
  const max = limit?.(item);
  return max !== undefined && item.description ? limitBullets(item.description, max) : item.description;
};

/** byStart: internships list by start date, as their editor does. */
function Experiences({ items, now, byStart, collection, edit, limit }: {
  items: IExperience[]; now: number; byStart?: boolean; collection: string; edit?: SheetEdit; limit?: Limit;
}) {
  const sorted = byStart ? [...items].sort((a, b) => (b.startDate ?? 0) - (a.startDate ?? 0)) : byRecency(items);
  return (
    <>
      {sorted.map((job, i) => wrap(edit, collection, job,
        <Entry
          key={job._id ?? i}
          title={<>
            {job.title}
            {job.workType && <span className={s.tag}>{SEP}{job.workType}</span>}
            <Org name={job.place} link={job.placeLink} location={job.placeLocation} />
          </>}
          when={job.startDate ? <When range={dateRange(job.startDate, job.endDate)} dur={duration(job.startDate, job.endDate, now)} /> : null}
          stack={job.stack}
          body={<Body markdown={limited(job, limit)} />}
        />
      ))}
    </>
  );
}

const gradeLine = (grade?: string) => {
  const value = grade?.trim();
  if (!value) return undefined;
  return /^grade\b/i.test(value) ? value : `Grade${NBSP}${value}`;
};

/** bullets(i): how many list items the i-th entry (newest first) keeps; all when not given. */
function Education({ items, bullets, compact, edit }: {
  items: (IExperience & { grade?: string })[]; bullets?: (i: number) => number; compact?: boolean; edit?: SheetEdit;
}) {
  return (
    <>
      {byRecency(items).map((edu, i) => wrap(edit, 'education', edu,
        <Entry
          key={edu._id ?? i}
          title={<>{edu.title}<Org name={edu.place} link={edu.placeLink} location={edu.placeLocation} /></>}
          when={edu.startDate ? <When range={dateRange(edu.startDate, edu.endDate)} /> : null}
          sub={compact ? undefined : gradeLine(edu.grade || edu.grades)}
          stack={compact ? undefined : edu.stack}
          body={compact ? null : <>
            {edu.topic?.trim() && <p className={s.txt}>Thesis: {edu.topic.trim()}</p>}
            <Body markdown={bullets && edu.description ? limitBullets(edu.description, bullets(i)) : edu.description}
            />
          </>}
        />
      ))}
    </>
  );
}

function Projects({ items, edit, limit, bare }: { items: IExperience[]; edit?: SheetEdit; limit?: Limit; bare?: Set<IExperience> }) {
  return (
    <>
      {byRecency(items).map((project, i) => {
        const links = (project.websites ?? []).filter((w) => w.name && safeLink(w.link));
        return wrap(edit, 'projects', project,
          <Entry
            key={project._id ?? i}
            title={<>
              {project.title.trim()}
              {links.length > 0 && (
                <span className={s.plinks}>
                  {links.map((w, j) => <span key={j}>{SEP}<A href={w.link} label={`${w.name}: ${project.title.trim()}`}>{w.name}</A></span>)}
                </span>
              )}
            </>}
            when={project.startDate ? <When range={yearRange(project.startDate, project.endDate)} /> : null}
            stack={project.stack}
            body={bare?.has(project) ? null : <Body markdown={limited(project, limit)} />}
          />
        );
      })}
    </>
  );
}

function Publications({ items, edit }: { items: IExperience[]; edit?: SheetEdit }) {
  return (
    <>
      {[...items].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).map((pub, i) => wrap(edit, 'publications', pub,
        <Entry
          key={pub._id ?? i}
          title={<>
            <span className={s.pub}><A href={pub.conferenceLink || pub.titleLink}>{pub.title.trim()}</A></span>
            {pub.conference && <span className={s.org}>{SEP}{pub.conference}</span>}
          </>}
          when={pub.date ? <When range={monthYear(pub.date)} /> : null}
          body={<Body markdown={pub.description} />}
        />
      ))}
    </>
  );
}

function Skills({ markdown, languages }: { markdown: string; languages: { title: string; level?: string; order?: number }[] }) {
  const rows = skillRows(markdown);
  // Highest order first, as the editor lists them.
  const languageLine = [...languages].sort((a, b) => (b.order ?? 0) - (a.order ?? 0)).map((l) => [l.title, l.level].filter(Boolean).join(' ')).join(', ');
  if (!rows) {
    return (
      <div className={s.skills}>
        <SafeMarkdown>{markdown}</SafeMarkdown>
        {languageLine && <p>Languages: {languageLine}</p>}
      </div>
    );
  }
  if (languageLine && !rows.some((r) => /^languages?$/i.test(r.label))) rows.push({ label: 'Languages', items: languageLine });
  return (
    <dl className={s.skills}>
      {rows.map((row, i) => (
        <div key={i}><dt>{row.label}</dt><dd><SafeMarkdown>{row.items}</SafeMarkdown></dd></div>
      ))}
    </dl>
  );
}

type Cert = IExperience & { date: number };

function CertRow({ cert, withIssuer }: { cert: Cert; withIssuer: boolean }) {
  const issuer = cert.issuer?.trim();
  return (
    <li>
      <span>
        <span className={s.ct}><A href={cert.credentialLink}>{cert.title.trim()}</A></span>
        {withIssuer && issuer && <span className={s.meta}><span className={s.sp}>{SEP}</span>{issuer}</span>}
      </span>
      {/* the comma shows where the side column puts the date after the issuer: "Coursera, Oct 2023" */}
      <span className={s.tm}>{withIssuer && issuer && <span className={s.cm}>, </span>}{monthYear(cert.date)}</span>
    </li>
  );
}

/** In the editor every certificate is its own entry (no groups), newest first, so each has its tools. */
function CertEntries({ items, edit }: { items: Cert[]; edit: SheetEdit }) {
  return (
    <>
      {[...items].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).map((cert) => wrap(edit, 'certifications', cert,
        <Entry
          key={cert._id}
          title={<>{cert.title}{cert.issuer && <span className={s.org}>{SEP}{cert.issuer}</span>}</>}
          when={cert.date ? <When range={monthYear(cert.date)} /> : null}
        />
      ))}
    </>
  );
}

/**
 * On the page an issuer's many certificates fold into a row that opens on click. Paper has nothing to click: the PDFs
 * list every certificate (`plain`), and the one-page PDF falls back to the count when the page is full (`counted`).
 */
function Certifications({ items, as }: { items: Cert[]; as: 'folded' | 'plain' | 'counted' }) {
  const { rows, groups } = groupCertifications(items.filter((c) => c.date), as === 'plain' ? Infinity : undefined);
  return (
    <ul className={s.list}>
      {rows.map((cert, i) => <CertRow key={cert._id ?? i} cert={cert} withIssuer />)}
      {groups.map((group) => {
        const count = `${group.items.length} ${group.issuer} certificates`;
        const years = <span className={s.tm}>{group.years}</span>;
        return (
          <li key={group.issuer} className={s.more}>
            {as === 'counted' ? <><span>{count}</span>{years}</> : (
              <details>
                <summary>
                  <span>{count} <span className={s.lk}><span className={s.op}>list</span><span className={s.cl}>hide</span></span></span>
                  {years}
                </summary>
                <ul className={s.list}>
                  {group.items.map((cert, i) => <CertRow key={cert._id ?? i} cert={cert} withIssuer={false} />)}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "<role> · <employer>". On a phone the employer is a second line and the dot is dropped (no dangling "·"). */
export function RoleLine({ title, at }: { title: string; at?: string }) {
  return <>{title}{at && <span className={s.at}><span className={s.dot}>{' · '}</span>{at}</span>}</>;
}

/** `role`: the current job, shown on screen when the CV has no title line of its own. The PDFs print the CV as it is. */
function Header({ info, role }: { info: IResumeProps['personalInfo']; role: Role | null }) {
  const photo = typeof info.photoSrc === 'string' && info.photoSrc ? info.photoSrc : null;
  const srcSet = imageSrcSet(photo);
  // "Munich, Germany": the PDFs show the city only (the rest is hidden in print).
  const comma = info.address?.indexOf(',') ?? -1;
  const city = comma > 0 ? info.address!.slice(0, comma) : info.address;
  const country = comma > 0 ? info.address!.slice(comma) : '';
  const phone = typeof info.phone === 'string' ? info.phone.trim() : '';
  const links: [IconDef, string, string | undefined][] = [
    [faLinkedin, 'LinkedIn', info.websites?.LinkedIn],
    [faGithub, 'GitHub', info.websites?.GitHub],
  ];
  return (
    <header className={s.band}>
      {photo && (
        <img className={s.photo} src={photo} srcSet={srcSet} sizes={srcSet && '(max-width: 760px) 96px, 128px'} width={128} height={128}
             alt={`Portrait of ${info.fullName}`} />
      )}
      <h1>{info.fullName}</h1>
      {role && (
        <p className={`${s.title} ${info.title?.trim() ? '' : s.screen}`}>
          <RoleLine title={role.title} at={role.at} />
        </p>
      )}
      <ul className={s.facts}>
        {city && (
          <li><Icon icon={faLocationDot} className={s.i} /><span>{city}{country && <span className={s.cty}>{country}</span>}</span></li>
        )}
        {info.email && (
          <li><Icon icon={faEnvelope} className={s.i} /><span><A href={`mailto:${info.email}`}>{info.email}</A></span></li>
        )}
        {/* Only in the admin's own data (and their :owner PDF): the public loader blanks the phone. */}
        {phone && (
          <li><Icon icon={faPhone} className={s.i} /><span><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></span></li>
        )}
        <li className={s.links}>
          {links.filter(([, , href]) => safeLink(href)).map(([icon, label, href]) => (
            <a key={label} href={safeLink(href)!} rel="noopener noreferrer">
              <Icon icon={icon} className={s.i} />{label}
            </a>
          ))}
        </li>
      </ul>
      {info.summary?.trim() && (
        <div className={s.sum}>
          <h2><Icon icon={faListAlt} className={s.i} />Summary</h2>
          <SafeMarkdown>{info.summary}</SafeMarkdown>
        </div>
      )}
    </header>
  );
}

/** Sections the one-page layout puts in the side column: Skills above, the rest below. */
const SIDE_TOP = new Set(['skills']);
const SIDE_REST = new Set(['certifications', 'publications', 'hobbies']);

/**
 * full: the CV page and the full PDF. onePage: the one-page PDF: two columns, main | side, with Skills first in the
 * DOM (first in the text layer), shorter Education.
 */
export function CvSheet({ data, now, variant = 'full', edit, print, step = 0, keepCertificates }: {
  data: IResumeProps; now: number; variant?: 'full' | 'onePage'; edit?: SheetEdit;
  /** The PDF (src/lib/print-document.ts): every certificate listed, and the one-page variant gets its header band. */
  print?: boolean;
  /** The one-page PDF's overflow policy: how many steps of the ladder in src/lib/cv-fit.ts are applied. */
  step?: number;
  /** Those steps without the one that counts certificates instead of listing them. */
  keepCertificates?: boolean;
}) {
  const onePage = variant === 'onePage';
  const header = <Header info={data.personalInfo} role={currentRole(data, now)} />;
  const fit = appliedFit(onePage && !edit ? fitSteps(data, now) : [], step, keepCertificates);
  const sections = [...((data.resumeSections ?? []) as Section[])]
    .filter((section) => edit || section.isVisible)
    .sort((a, b) => b.order - a.order);

  // The public loader drops hidden entries and those that have not started yet; do the same so the admin's view
  // matches it. The editor shows them all (and marks them).
  const shown = <T extends { isVisible?: boolean }>(items: T[] | undefined): T[] => edit ? [...(items ?? [])] : visible(items);
  const started = <T extends IExperience>(items: T[] | undefined): T[] =>
    edit ? [...(items ?? [])] : visible(items).filter((item) => !item.startDate || item.startDate < now);
  // A section the editor shows even when empty (it has an Add button), and one visitors see only with entries.
  const section = (name: string, icon: IconDef, title: string, count: number, body: ReactNode) =>
    count || edit ? <CvSection icon={icon} title={title} name={name} edit={edit}>{body}</CvSection> : null;

  const render = (name: string): ReactNode => {
    switch (name) {
      case 'skills': {
        const markdown = data.skills?.description ?? '';
        if (!markdown.trim() && !edit) return null;
        const view = <Skills markdown={markdown} languages={visible(data.languages)} />;
        return section('skills', faLaptopCode, 'Skills', 1, edit ? edit.block('skills', view) : view);
      }
      case 'jobExperience': {
        const items = started(data.jobExperience);
        return section(name, faSuitcase, 'Experience', items.length, <Experiences items={items} now={now} collection={name} edit={edit} limit={limit} />);
      }
      case 'internships': {
        const items = started(data.internships);
        return section(name, faMicroscope, 'Internships', items.length, <Experiences items={items} now={now} byStart collection={name} edit={edit} limit={limit} />);
      }
      case 'education': {
        const items = started(data.education);
        const bullets = onePage ? (i: number) => (i === 0 ? 2 : 1) : undefined;
        return section(name, faGraduationCap, 'Education', items.length, <Education items={items} bullets={bullets} compact={fit.compactEducation} edit={edit} />);
      }
      case 'projects': {
        const items = started(data.projects);
        return section(name, faRulerCombined, 'Projects', items.length, <Projects items={items} edit={edit} limit={limit} bare={fit.noDescription} />);
      }
      case 'publications': {
        const items = shown(data.publications);
        return section(name, faBookOpen, items.length > 1 ? 'Publications' : 'Publication', items.length, <Publications items={items} edit={edit} />);
      }
      case 'certifications': {
        const items = shown(data.certifications) as Cert[];
        return section(name, faAward, 'Certifications', items.length,
          edit ? <CertEntries items={items} edit={edit} /> : <Certifications items={items} as={!print ? 'folded' : fit.groupCertificates ? 'counted' : 'plain'} />);
      }
      case 'hobbies': {
        if (fit.noInterests) return null;
        const items = [...visible(data.hobbies)].sort((a, b) => b.order - a.order); // the editor lists the highest order first
        const view = <p className={s.txt}>{items.map((h) => h.title).join(SEP)}</p>;
        return section(name, faMagic, 'Interests', items.length, edit ? edit.block('hobbies', view) : view);
      }
      default:
        return null; // languages: a row in Skills
    }
  };

  const limit: Limit | undefined = fit.oneBullet.size ? (item) => (fit.oneBullet.has(item) ? 1 : undefined) : undefined;

  const list = (names: { name: string }[]) =>
    names.map((section) => <Fragment key={section.name}>{render(section.name)}</Fragment>);

  if (!onePage) {
    return (
      <div className={s.sheet}>
        {edit ? edit.block('header', header) : header}
        {list(sections)}
      </div>
    );
  }
  return (
    <div className={`${s.sheet} ${s.onep} ${fit.tight ? s.tight : ''}`}>
      {print && header}
      <div className={s.cols}>
        <div className={`${s.side} ${s.sk}`}>{list(sections.filter((x) => SIDE_TOP.has(x.name)))}</div>
        <div className={s.main}>{list(sections.filter((x) => !SIDE_TOP.has(x.name) && !SIDE_REST.has(x.name)))}</div>
        <div className={`${s.side} ${s.rest}`}>{list(sections.filter((x) => SIDE_REST.has(x.name)))}</div>
      </div>
    </div>
  );
}

/** The strip above the sheet: page title, then the PDF downloads. A paragraph: the h1 is the name below. */
export function CvTop() {
  return (
    <div className={s.cvtop}>
      <p className={s.pt}>Curriculum vitae</p>
      <PdfLinks />
    </div>
  );
}

/** The two PDF downloads: the full CV is the button. */
export function PdfLinks() {
  return (
    <p className={`${ui.actions} ${s.btns}`}>
      <a className={ui.link} href="/resume-single-page.pdf">One page (PDF)</a>
      <a className={ui.btn} href="/resume.pdf">Download CV (PDF)</a>
    </p>
  );
}

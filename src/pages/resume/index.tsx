import React, { useState } from 'react';
import dynamic from 'next/dynamic';


import { ICommonReqResumeSectionProps, IResumeComponentLists, IResumeComponentSections, IResumeProps, IResumeReqSectionComponent, TResumeSectionName, sortByKey } from '@/components/resume/common';
import { PersonalInfo } from '@/components/resume/PersonalInfo';
import { JobExperienceList, JobExperienceSection } from '@/components/resume/Job';
import { EduExperienceList, EduSection } from '@/components/resume/Education';
import { InternshipList, InternshipSection } from '@/components/resume/Internship';
import { SkillsList, SkillsSection } from '@/components/resume/Skills';
import { LanguagesList, LanguagesSection } from '@/components/resume/Languages';
import { CertificationList, CertificationsSection } from '@/components/resume/Certifications';
import { ProjectsList, ProjectsSection } from '@/components/resume/Projects';
import { PublicationsList, PublicationsSection } from '@/components/resume/Publications';
import { HobbiesList, HobbiesSection } from '@/components/resume/Hobbies';

import styles from './resume.module.scss';
import { getServerSession } from 'next-auth';
import { GetServerSidePropsContext } from 'next';
import Head from 'next/head';
import { getDb } from '@/lib/mongodb';
import { CvSheet, CvTop } from '@/components/cv/CvSheet';
import { StatusSheet } from '@/components/common/StatusSheet';
import { getAuthOptions } from '@/lib/auth-options';
import { loadResumeData } from '@/lib/resume-data';
import { onePagePages } from '@/lib/pdf-fit';
import { hasPublicPortfolio } from '@/lib/portfolio-data';

/** `now`: the server's clock, so durations hydrate to the same text. */
type ResumePageProps = IResumeProps & {
  unavailable?: boolean; now?: number; hasPortfolio?: boolean;
  /** Admin only: pages of the last one-page PDF of this content (src/lib/pdf-fit.ts); null if not rendered yet. */
  onePagePdfPages?: number | null;
};

interface IResumeSection {
  _id?: string
  name: TResumeSectionName
  isVisible: boolean
  order: number
}

export const DEFAULT_PREVIEW_URL = '/api/pagePreviews/Resume.jpg';

// The admin's bar, toasts and editor: loaded only for the admin, in the browser (src/components/admin).
// A failed chunk load (e.g. a tab open across a deploy) leaves the page as visitors see it instead of breaking it.
const AdminCv = dynamic(() => import('@/components/admin/AdminCv').catch((error) => {
  console.error('Loading the editor failed', error);
  return () => null;
}), { ssr: false });

export default function Resume( props: ResumePageProps ) {
  if (props.unavailable) {
    return (
      <>
        <Head><title>CV unavailable</title></Head>
        <CvTop />
        <StatusSheet title="The CV is unavailable right now">
          Please try again in a few minutes. The PDF downloads above may still work.
        </StatusSheet>
      </>
    );
  }
  return <ResumeView {...props} />;
}

function ResumeView( props: ResumePageProps ) {
  const [editing, setEditing] = useState(false);
  const [firstNow] = useState(() => props.now ?? Date.now());
  const now = props.now ?? firstNow;
  // The exports (and ?singlePage=true) render the legacy layout until the PDFs are rebuilt (Phase G).
  const showSheet = !props.forExport && !props.shortVersion;

  const head = (
    <Head>
      <title>{showSheet ? `${props.personalInfo?.fullName || 'Anatolii Tsirkunenko'} · CV` : `Resume${props.forExport ? ' Export' : ''} | Anatolii Tsirkunenko`}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="author" content="Anatolii Tsirkunenko"/>
      <meta name="description" content="Software Developer with Embedded and Web experience"/>
      <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
      <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
      <link rel="icon" href="/favicon.ico" />
    </Head>
  );

  if (showSheet) {
    return (
      <>
        {head}
        {props.isAdmin && <AdminCv data={props} now={now} editing={editing} setEditing={setEditing} onePagePdfPages={props.onePagePdfPages} />}
        {/* Kept mounted while editing: back in view mode the sheet does not fade in a second time. */}
        <div hidden={editing}><CvTop /><CvSheet data={props} now={now} /></div>
      </>
    );
  }

  const resumeListsMapping: IResumeComponentLists = {
    jobExperience: JobExperienceList,
    education: EduExperienceList,
    internships: InternshipList,
    skills: SkillsList,
    languages: LanguagesList,
    certifications: CertificationList,
    projects: ProjectsList,
    publications: PublicationsList,
    hobbies: HobbiesList,
  };
  const resumeSectionsMapping: IResumeComponentSections = {
    jobExperience: JobExperienceSection,
    education: EduSection,
    internships: InternshipSection,
    skills: SkillsSection,
    languages: LanguagesSection,
    certifications: CertificationsSection,
    projects: ProjectsSection,
    publications: PublicationsSection,
    hobbies: HobbiesSection,
  };
  const noop = () => {};
  const resumeSections: IResumeSection[] = sortByKey(props.resumeSections, 'order', true);
  const commonSectionProps: ICommonReqResumeSectionProps = {
    editModeEnabled: false,
    order: 0,
    isVisible: true,
    orderSetter: noop,
    visibilitySetter: noop,
    shortVersion: props.shortVersion
  };
  const commonSectionCompProps: IResumeReqSectionComponent = {
    editModeEnabled: false,
    sectionVisible: true,
    forExport: props.forExport,
    shortVersion: props.shortVersion
  };

  return (
    <>
    {head}
    <div className={`${styles.resume} ${props.forExport ? styles.forExport : 'force-light'}`} id={styles.root}>
      {props.shortVersion ?
        <div className={styles.onePage}>
          <PersonalInfo
            data={props?.personalInfo}
            editModeEnabled={false}
            forExport={props.forExport}
            singlePage={props.shortVersion}
          />
          <div className={styles.container}>
            <div className={styles.left}>
              {React.createElement(resumeSectionsMapping['jobExperience'], { ...commonSectionProps, sectionName: 'jobExperience' })}
              {React.createElement(resumeListsMapping['jobExperience'], { ...commonSectionCompProps, data: props['jobExperience'] })}
              {React.createElement(resumeSectionsMapping['projects'], { ...commonSectionProps, sectionName: 'projects' })}
              {React.createElement(resumeListsMapping['projects'], { ...commonSectionCompProps, data: props['projects'] })}
              {React.createElement(resumeSectionsMapping['education'], { ...commonSectionProps, sectionName: 'education' })}
              {React.createElement(resumeListsMapping['education'], { ...commonSectionCompProps, data: props['education'] })}
            </div>
            <div className={styles.right}>
              {React.createElement(resumeSectionsMapping['skills'], { ...commonSectionProps, sectionName: 'skills' })}
              {React.createElement(resumeListsMapping['skills'], { ...commonSectionCompProps, data: props['skills'] })}
              {React.createElement(resumeSectionsMapping['certifications'], { ...commonSectionProps, sectionName: 'certifications' })}
              {React.createElement(resumeListsMapping['certifications'], { ...commonSectionCompProps, data: props['certifications'] })}
              {React.createElement(resumeSectionsMapping['publications'], { ...commonSectionProps, sectionName: 'publications' })}
              {React.createElement(resumeListsMapping['publications'], { ...commonSectionCompProps, data: props['publications'] })}
              {React.createElement(resumeSectionsMapping['hobbies'], { ...commonSectionProps, sectionName: 'hobbies' })}
              {React.createElement(resumeListsMapping['hobbies'], { ...commonSectionCompProps, data: props['hobbies'] })}
            </div>
          </div>
        </div>
      :
        <>
          <PersonalInfo
            data={props?.personalInfo}
            editModeEnabled={false}
            forExport={props.forExport}
          />
          {resumeSections.map((resumeSection: IResumeSection, idx: number) => (
            <div key={idx}>
              {React.createElement(resumeSectionsMapping[resumeSection.name], { editModeEnabled: false,
                                                          sectionName: resumeSection.name,
                                                          order: resumeSection.order,
                                                          isVisible: resumeSection.isVisible,
                                                          orderSetter: noop,
                                                          visibilitySetter: noop })}
              {React.createElement(resumeListsMapping[resumeSection.name], { data: props[resumeSection.name],
                                                        editModeEnabled: false,
                                                        sectionVisible: resumeSection.isVisible,
                                                        forExport: props.forExport,
                                                        shortVersion: props.shortVersion })}
              </div>
          ))}
        </>
      }
    </div>
    </>
  );
}

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    const session = await getServerSession(context.req, context.res, getAuthOptions());
    const isAdmin = session?.user?.role === 'admin';
    const db = await getDb();
    const [props, hasPortfolio] = await Promise.all([
      loadResumeData(db, { audience: isAdmin ? 'admin' : 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
    ]);
    (props as ResumePageProps).hasPortfolio = hasPortfolio;
    props.shortVersion = context.query.singlePage === 'true';
    props.forExport = false;
    props.isAdmin = isAdmin;
    (props as ResumePageProps).now = Date.now();
    if (isAdmin) {
      context.res.setHeader('Cache-Control', 'private, no-store');
      (props as ResumePageProps).onePagePdfPages = onePagePages() ?? null;
    }
    return { props: props as ResumePageProps };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as ResumePageProps };
  }
}

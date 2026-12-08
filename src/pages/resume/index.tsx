import { Icon } from "@/components/common/Icon";
import React, { useEffect, useRef, useState } from 'react';
import { faFilePdf, faPencil, faSave, faEllipsisV } from "@/components/common/icons";


import { ICommonReqResumeSectionProps, IResumeComponentLists, IResumeComponentSections, IResumeProps, IResumeReqSectionComponent, TResumeSectionName, TResumeSectionOrder, TResumeSectionVisibility, sortByKey } from '@/components/resume/common';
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
import Router from 'next/router';
import { compUpdate, forgetFailedWrites, reportApiError, retryFailedWrites, whenWritesSettled } from '@/components/resume/common/api-helpers';
import { CvSheet, CvTop } from '@/components/cv/CvSheet';
import { StatusSheet } from '@/components/common/StatusSheet';
import { getAuthOptions } from '@/lib/auth-options';
import { loadResumeData } from '@/lib/resume-data';
import { hasPublicPortfolio } from '@/lib/portfolio-data';

/** `now`: the server's clock, so durations hydrate to the same text. */
type ResumePageProps = IResumeProps & { unavailable?: boolean; now?: number; hasPortfolio?: boolean };

interface IResumeSection {
  _id?: string
  name: TResumeSectionName
  isVisible: boolean
  order: number
}

export const DEFAULT_PREVIEW_URL = '/api/pagePreviews/Resume.jpg';

const RestButton = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: any) {
      if (isOpen && ref.current && !ref.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    // Bind the event listener
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      // Unbind the event listener on clean up
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const exportJson = () => {
    fetch('/api/resume')
      .then((response) => {
        if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { response: { status: response.status } });
        return response.blob();
      })
      .then((blob) => {
        // create file link in browser's memory
        const href = URL.createObjectURL(blob);
    
        // create "a" HTML element with href to file & click
        const link = document.createElement('a');
        link.href = href;
        link.setAttribute('download', `${(new Date()).toISOString().slice(0, 10).replaceAll('-', '')}_resumeData.json`); //or any other extension
        document.body.appendChild(link);
        link.click();
    
        // clean up "a" element & remove ObjectURL
        document.body.removeChild(link);
        URL.revokeObjectURL(href);
        setIsOpen(false);
      })
      .catch((error) => reportApiError('Export', error));
  }

  return (
    <>
      <div 
        className={`${styles.restButton}`}
        onClick={() => {setIsOpen(!isOpen)}}
      >
        <Icon icon={faEllipsisV} size='xl' />
      </div>
      <div className={isOpen ? `${styles.restPanel} ${styles.opened}` : styles.restPanel}
           ref={ref}>
        <p className={styles.restEl}>
          Import JSON (temporarily disabled)
        </p>
        <p className={styles.restEl} onClick={exportJson}>
          Export JSON
        </p>
      </div>
    </>
  );
}

const PdfDownloadButton = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: any) {
      if (isOpen && ref.current && !ref.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    // Bind the event listener
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      // Unbind the event listener on clean up
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <>
      <div 
        className={`${styles.downloadButton}`}
        onClick={() => {setIsOpen(!isOpen)}}
      >
        <span className={isOpen ? `${styles.downloadTooltipText} ${styles.opened}` : styles.downloadTooltipText}>
          Download PDF
        </span>
        <Icon icon={faFilePdf} size='xl' />
      </div>
      <div className={isOpen ? `${styles.downloadPanel} ${styles.opened}` : styles.downloadPanel}
           ref={ref}>
        <a className={styles.downloadEl}
           href="/resume.pdf"
           target="_blank"
           rel="noopener noreferrer"
        >
          Download Full
        </a>
        <a className={styles.downloadEl}
           href="/resume-single-page.pdf"
           target="_blank"
           rel="noopener noreferrer"
        >
          Download Short
        </a>
      </div>
    </>
  );
}

const PdfDownloadButtonSingle = () => {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <a
      href="/resume.pdf"
      target="_blank"
      rel="noopener noreferrer"
    >
      <div className={`${styles.downloadButton}`}>
        <span className={styles.downloadTooltipText}>
          Download PDF
        </span>
          <Icon icon={faFilePdf} size='xl' />
      </div>
    </a>
  );
}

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

/** view: the v7 sheet; edit: the editors; saving: the editors, read-only, until the saves finish and the page has
 * reloaded its data. */
type Mode = 'view' | 'edit' | 'saving';

function ResumeView( props: ResumePageProps ) {
  let resumeListsMapping: IResumeComponentLists = {
    jobExperience: JobExperienceList,
    education: EduExperienceList,
    internships: InternshipList,
    skills: SkillsList,
    languages: LanguagesList,
    certifications: CertificationList,
    projects: ProjectsList,
    publications: PublicationsList,
    hobbies: HobbiesList,
  }
  
  let resumeSectionsMapping: IResumeComponentSections = {
    jobExperience: JobExperienceSection,
    education: EduSection,
    internships: InternshipSection,
    skills: SkillsSection,
    languages: LanguagesSection,
    certifications: CertificationsSection,
    projects: ProjectsSection,
    publications: PublicationsSection,
    hobbies: HobbiesSection,
  }

  const [resumeSections, setResumeSections] = useState<IResumeSection[]>(sortByKey(props.resumeSections, 'order', true));
  const [mode, setMode] = useState<Mode>('view');
  const [firstNow] = useState(() => props.now ?? Date.now());
  const now = props.now ?? firstNow;
  const editModeEnabled = mode === 'edit';
  // The exports render the editors' layout until the PDFs are rebuilt (Phase G).
  const showSheet = mode === 'view' && !props.forExport && !props.shortVersion;

  const startEditing = () => {
    setResumeSections(sortByKey([...props.resumeSections], 'order', true));
    setMode('edit');
  };
  // Leaving edit mode re-renders the editors with editModeEnabled false, which makes each changed item save. Once
  // every save has finished, reload the page data (also picks up a new section order) and show the sheet again.
  const stopEditing = () => setMode((current) => current === 'edit' ? 'saving' : current);

  useEffect(() => forgetFailedWrites, []);

  useEffect(() => {
    if (mode !== 'saving') return;
    let active = true;
    // The items' own saves have been sent by now (child effects run first); resend any that failed before.
    retryFailedWrites();
    whenWritesSettled()
      .then(async (failed) => {
        // A failed save was reported; stay in the editors so the unsaved text is still there to retry.
        if (failed) return 'edit' as const;
        await Router.replace(Router.asPath, undefined, { scroll: false });
        return 'view' as const;
      })
      .catch((error) => { console.error('Reload after saving failed', error); return 'view' as const; })
      .then((next) => { if (active) setMode(next); });
    return () => { active = false; };
  }, [mode]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      let charCode = String.fromCharCode(e.which).toLowerCase();
      if ((e.ctrlKey || e.metaKey) && charCode === 's') {
          e.preventDefault();
          // Commit the field being typed in first: the editors take a field's value on blur.
          (document.activeElement as HTMLElement | null)?.blur?.();
          stopEditing();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    // Don't forget to clean up
    return function cleanup() {
      document.removeEventListener('keydown', handleKeyDown);
    }
  }, []);

  const changeResumeSection = (name: TResumeSectionName, parameter: string, value: number | boolean ) => {
    let section: IResumeSection | undefined;
    setResumeSections((previousResumeSections: IResumeSection[]) =>
      previousResumeSections.map((resumeSection: IResumeSection, idx: number) => {
        if (resumeSection.name === name) {
            section = {...resumeSection, [parameter]: value};
            return section;
        } else {
          return resumeSection;
        }
      }))
    if (section?._id) {
      compUpdate('resume', 'resumeSections', section, section._id);
    }
  };

  const handleSectionVisibility: TResumeSectionVisibility = (section, isVisible) => {
    changeResumeSection(section, 'isVisible', isVisible);
  }

  const handleSectionOrder: TResumeSectionOrder = (section, order) => {
    changeResumeSection(section, 'order', order);
  }

  const renderEditResume = () => {
    if (mode !== 'view') {
      return (
        <div 
          className={`${styles.editResume} ${styles.stop}`}
          onClick={stopEditing}
        >
          <Icon icon={faSave} size='xl' />
        </div>
      );
    } else {
      return (
        <div 
          className={`${styles.editResume} ${styles.edit}`}
          onClick={startEditing}
        >
          <Icon icon={faPencil} size='xl' />
        </div>
      );
    }
  }

  const renderAdminButtons = () => {
    if (props.isAdmin) {
      return (
        <>
          {renderEditResume()}
          <RestButton/>
        </>
      )
    }
    return <></>;
  }

  const commonSectionProps: ICommonReqResumeSectionProps = {
    editModeEnabled: editModeEnabled,
    order: 0, 
    isVisible: true,
    orderSetter: handleSectionOrder,
    visibilitySetter: handleSectionVisibility,
    shortVersion: props.shortVersion
  }

  const commonSectionCompProps: IResumeReqSectionComponent = {
    editModeEnabled: editModeEnabled, 
    sectionVisible: true,
    forExport: props.forExport,
    shortVersion: props.shortVersion
  }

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
        {renderAdminButtons()}
        <CvTop />
        <CvSheet data={props} now={now} />
      </>
    );
  }

  return (
    <>
    {head}
    {props.forExport ? (
      <></>
    ) : (
      <>
        <PdfDownloadButtonSingle/>
        {renderAdminButtons()}
      </>
    )}
    <div className={`${styles.resume} ${props.forExport ? styles.forExport : 'force-light'}`} id={styles.root}>
      {props.shortVersion ? 
        <div className={styles.onePage}>
          <PersonalInfo
            data={props?.personalInfo}
            editModeEnabled={editModeEnabled}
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
            editModeEnabled={editModeEnabled}
            forExport={props.forExport}
          />
          {resumeSections.map((resumeSection: IResumeSection, idx: number) => (
            <div key={idx}>
              {React.createElement(resumeSectionsMapping[resumeSection.name], { editModeEnabled: editModeEnabled, 
                                                          sectionName: resumeSection.name,
                                                          order: resumeSection.order, 
                                                          isVisible: resumeSection.isVisible,
                                                          orderSetter: handleSectionOrder,
                                                          visibilitySetter: handleSectionVisibility })}
              {React.createElement(resumeListsMapping[resumeSection.name], { data: props[resumeSection.name],
                                                        editModeEnabled: editModeEnabled, 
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
    if (isAdmin) context.res.setHeader('Cache-Control', 'private, no-store');
    return { props: props as ResumePageProps };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as ResumePageProps };
  }
}

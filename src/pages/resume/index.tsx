import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilePdf, faPencil, faSave, faEllipsisV } from '@fortawesome/free-solid-svg-icons';

import '@fortawesome/fontawesome-svg-core/styles.css';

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
import axios from 'axios';
import Router from 'next/router';
import localFont from 'next/font/local';
import { compUpdate } from '@/components/resume/common/api-helpers';
import { getAuthOptions } from '@/lib/auth-options';
import { loadResumeData } from '@/lib/resume-data';
import { sendResumePdf } from '@/lib/resume-pdf';

type ResumePageProps = IResumeProps & { unavailable?: boolean };

interface IResumeSection {
  _id?: string
  name: TResumeSectionName
  isVisible: boolean
  order: number
}

export const DEFAULT_PREVIEW_URL = '/api/pagePreviews/Resume.jpg';

const myFont = localFont({ src: [
  {
    path: '../../../public/fonts/calibri.ttf',
    weight: '400',
    style: 'normal'
  },
  {
    path: '../../../public/fonts/calibrib.ttf',
    weight: '700',
    style: 'normal'
  }
  // TODO: add italic/bold italic
] });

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
    axios.get('/api/resume', {responseType: 'blob'})
      .then((response) => {
        // create file link in browser's memory
        const href = URL.createObjectURL(response.data);
    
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
      });
  }

  return (
    <>
      <div 
        className={`${styles.restButton}`}
        onClick={() => {setIsOpen(!isOpen)}}
      >
        <FontAwesomeIcon icon={faEllipsisV} size='xl' />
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
        <FontAwesomeIcon icon={faFilePdf} size='xl' />
      </div>
      <div className={isOpen ? `${styles.downloadPanel} ${styles.opened}` : styles.downloadPanel}
           ref={ref}>
        <a className={styles.downloadEl}
           href="/resume?pdf=true"
           target="_blank"
           rel="noopener noreferrer"
        >
          Download Full
        </a>
        <a className={styles.downloadEl}
           href="/resume?pdf=true&outline=true"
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
      href="/resume?pdf=true"
      target="_blank"
      rel="noopener noreferrer"
    >
      <div className={`${styles.downloadButton}`}>
        <span className={styles.downloadTooltipText}>
          Download PDF
        </span>
          <FontAwesomeIcon icon={faFilePdf} size='xl' />
      </div>
    </a>
  );
}

export default function Resume( props: ResumePageProps ) {
  if (props.unavailable) {
    return <p>The resume is temporarily unavailable. Please try again later.</p>;
  }
  return <ResumeView {...props} />;
}

function ResumeView( props: IResumeProps ) {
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
  const [editModeEnabled, setEditModeEnabled] = useState(false);
  const [isReloadPending, setIsReloadPending] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      let charCode = String.fromCharCode(e.which).toLowerCase();
      if ((e.ctrlKey || e.metaKey) && charCode === 's') {
          e.preventDefault();
          setEditModeEnabled(false);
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
    setIsReloadPending(true);
  }

  const updateResumeSections = () => {
    if (isReloadPending) {
      Router.reload();
    }
  }

  const renderEditResume = () => {
    if (editModeEnabled) {
      return (
        <div 
          className={`${styles.editResume} ${styles.stop}`}
          onClick={() => {
            setEditModeEnabled(false);
            updateResumeSections();
          }}
        >
          <FontAwesomeIcon icon={faSave} size='xl' />
        </div>
      );
    } else {
      return (
        <div 
          className={`${styles.editResume} ${styles.edit}`}
          onClick={() => {setEditModeEnabled(true)}}
        >
          <FontAwesomeIcon icon={faPencil} size='xl' />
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

  return (
    <main>
    <Head>
      <title>Resume{props.forExport ? ' Export' : ''} | Anatolii Tsirkunenko</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="author" content="Anatolii Tsirkunenko"/>
      <meta name="description" content="Software Developer with Embedded and Web experience"/>
      <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
      <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
      <link rel="icon" href="/favicon.ico" />
    </Head>
    {props.forExport ? (
      <></>
    ) : (
      <>
        <PdfDownloadButtonSingle/>
        {renderAdminButtons()}
      </>
    )}
    <div className={`${myFont.className} ${styles.resume} ${props.forExport ? styles.forExport : ''}`} id={styles.root}>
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
              {resumeSectionsMapping['jobExperience']({ ...commonSectionProps, sectionName: 'jobExperience' })}
              {resumeListsMapping['jobExperience']({ ...commonSectionCompProps, data: props['jobExperience'] })}
              {resumeSectionsMapping['projects']({ ...commonSectionProps, sectionName: 'projects' })}
              {resumeListsMapping['projects']({ ...commonSectionCompProps, data: props['projects'] })}
              {resumeSectionsMapping['education']({ ...commonSectionProps, sectionName: 'education' })}
              {resumeListsMapping['education']({ ...commonSectionCompProps, data: props['education'] })}
            </div>
            <div className={styles.right}>
              {resumeSectionsMapping['skills']({ ...commonSectionProps, sectionName: 'skills' })}
              {resumeListsMapping['skills']({ ...commonSectionCompProps, data: props['skills'] })}
              {resumeSectionsMapping['certifications']({ ...commonSectionProps, sectionName: 'certifications' })}
              {resumeListsMapping['certifications']({ ...commonSectionCompProps, data: props['certifications'] })}
              {resumeSectionsMapping['publications']({ ...commonSectionProps, sectionName: 'publications' })}
              {resumeListsMapping['publications']({ ...commonSectionCompProps, data: props['publications'] })}
              {resumeSectionsMapping['hobbies']({ ...commonSectionProps, sectionName: 'hobbies' })}
              {resumeListsMapping['hobbies']({ ...commonSectionCompProps, data: props['hobbies'] })}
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
              {resumeSectionsMapping[resumeSection.name]({ editModeEnabled: editModeEnabled, 
                                                          sectionName: resumeSection.name,
                                                          order: resumeSection.order, 
                                                          isVisible: resumeSection.isVisible,
                                                          orderSetter: handleSectionOrder,
                                                          visibilitySetter: handleSectionVisibility })}
              {resumeListsMapping[resumeSection.name]({ data: props[resumeSection.name],
                                                        editModeEnabled: editModeEnabled, 
                                                        sectionVisible: resumeSection.isVisible,
                                                        forExport: props.forExport,
                                                        shortVersion: props.shortVersion })}
              </div>
          ))}
        </>
      }
    </div>
    </main>
  );
}

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    if (context.query.pdf === 'true') {
      await sendResumePdf(context, context.query.singlePage === 'true');
      return { props: {} as ResumePageProps };
    }

    const session = await getServerSession(context.req, context.res, getAuthOptions());
    const isAdmin = session?.user?.role === 'admin';
    const db = await getDb();
    const props = await loadResumeData(db, { audience: isAdmin ? 'admin' : 'public' });
    props.shortVersion = context.query.singlePage === 'true';
    props.forExport = false;
    props.isAdmin = isAdmin;
    if (isAdmin) context.res.setHeader('Cache-Control', 'private, no-store');
    return { props: props as ResumePageProps };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as ResumePageProps };
  }
}

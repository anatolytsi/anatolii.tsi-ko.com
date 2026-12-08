import { Icon } from "@/components/common/Icon";
import { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { useEffect, useRef, useState } from "react";
import { getServerSession } from "next-auth";
import { getDb } from '@/lib/mongodb';
import { faEllipsisV, faPencil, faSave } from "@/components/common/icons";
import Router from "next/router";

import styles from './portfolio.module.scss';
import { IPortfolioExperience, PortfolioExperience } from "@/components/portfolio/PortfolioExperience";
import { getAuthOptions } from "@/lib/auth-options";
import { hasPublicPortfolio, loadPortfolioData } from "@/lib/portfolio-data";
import { forgetFailedWrites, reportApiError, retryFailedWrites, whenWritesSettled } from "@/components/resume/common/api-helpers";
import { PortfolioSheet, PortfolioTop, publicProjects } from "@/components/portfolio/PortfolioSheet";
import { StatusSheet } from "@/components/common/StatusSheet";

interface IPortfolioProps {
    forExport: boolean
    isAdmin: boolean
    portfolioExps: IPortfolioExperience[]
    photosList: string[]
}

type PortfolioPageProps = IPortfolioProps & { unavailable?: boolean; now?: number; hasPortfolio?: boolean };

export const DEFAULT_PREVIEW_URL = '/api/pagePreviews/Portfolio.jpg';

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
    fetch('/api/portfolio')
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
        link.setAttribute('download', `${(new Date()).toISOString().slice(0, 10).replaceAll('-', '')}_portfolioData.json`); //or any other extension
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

export default function Portfolio( props: PortfolioPageProps ) {
    if (props.unavailable) {
        return (
            <>
                <Head><title>Portfolio unavailable</title></Head>
                <PortfolioTop />
                <StatusSheet title="The portfolio is unavailable right now">
                    Please try again in a few minutes. The PDF download above may still work.
                </StatusSheet>
            </>
        );
    }
    return <PortfolioView {...props} />;
}

/** view: the v7 sheet; edit: the editors; saving: the editors, read-only, until the saves finish and the page has
 * reloaded its data (as on the CV page). */
type Mode = 'view' | 'edit' | 'saving';

function PortfolioView( props: PortfolioPageProps ) {
    const [mode, setMode] = useState<Mode>('view');
    const [gallery, setGallery] = useState(props.photosList);
    const [firstNow] = useState(() => props.now ?? Date.now());
    const now = props.now ?? firstNow;
    const editModeEnabled = mode === 'edit';
    // The export renders the editors' layout until the PDFs are rebuilt (Phase G).
    const showSheet = mode === 'view' && !props.forExport;

    const startEditing = () => setMode('edit');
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
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            // Commit the field being typed in first: the editors take a field's value on blur.
            (document.activeElement as HTMLElement | null)?.blur?.();
            stopEditing();
        }
      }
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }, []);

    const addPictureToGallery = (pictureUrl: string) => {
      setGallery((current) => [...current, pictureUrl]);
    }

    const renderAdminButtons = () => {
      if (!props.isAdmin) return null;
      return (
        <>
          <div
            className={`${styles.editPortfolio} ${mode === 'view' ? styles.edit : styles.stop}`}
            onClick={mode === 'view' ? startEditing : stopEditing}
          >
            <Icon icon={mode === 'view' ? faPencil : faSave} size='xl' />
          </div>
          <RestButton/>
        </>
      );
    }

    const head = (
      <Head>
          <title>{props.forExport ? 'Portfolio Export | Anatolii Tsirkunenko' : 'Portfolio · Anatolii Tsirkunenko'}</title>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="author" content="Anatolii Tsirkunenko"/>
          <meta name="description" content="Software Developer with Embedded and Web experience"/>
          <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
          <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
          <link rel="icon" href="/favicon.ico" />
      </Head>
    );

    if (showSheet) {
      const hasProjects = publicProjects(props.portfolioExps, now).length > 0;
      return (
        <>
          {head}
          {renderAdminButtons()}
          {hasProjects && <PortfolioTop />}
          <PortfolioSheet items={props.portfolioExps} now={now} onAdd={props.isAdmin ? startEditing : undefined} />
        </>
      );
    }

    return (
        <>
            {head}
            {props.forExport ? null : renderAdminButtons()}
            <div className={`${styles.portfolio} ${props.forExport ? styles.forExport : 'force-light'}`} id={styles.root}>
                <div className={styles.head}>
                    <h1>
                        Portfolio
                    </h1>
                    <p>
                        Anatolii Tsirkunenko
                    </p>
                </div>
                <div className={styles.experiences}>
                    {props.portfolioExps.map((portfolioExp: IPortfolioExperience, idx: number) => (
                        <PortfolioExperience forExport={props.forExport} editModeEnabled={editModeEnabled} isAdmin={props.isAdmin}
                                             portfolioExperience={portfolioExp} key={portfolioExp.experience._id ?? idx} isLast={idx === (props.portfolioExps.length - 1)}
                                             gallery={gallery} addPictureToGallery={addPictureToGallery} />
                    ))}
                </div>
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
            loadPortfolioData(db, { audience: isAdmin ? 'admin' : 'public' }),
            hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
        ]);
        props.forExport = false;
        props.isAdmin = isAdmin;
        Object.assign(props, { now: Date.now(), hasPortfolio });
        if (isAdmin) context.res.setHeader('Cache-Control', 'private, no-store');
        return { props: props as PortfolioPageProps };
    } catch (e) {
        console.error(e);
        context.res.statusCode = 503;
        return { props: { unavailable: true } as PortfolioPageProps };
    }
}

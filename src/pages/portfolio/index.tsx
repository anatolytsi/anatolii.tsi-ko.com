import { Icon } from "@/components/common/Icon";
import { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { useEffect, useRef, useState } from "react";
import { getServerSession } from "next-auth";
import { getDb } from '@/lib/mongodb';
import { faEllipsisV, faFilePdf, faPencil, faSave } from "@/components/common/icons";

import styles from './portfolio.module.scss';
import { IPortfolioExperience, PortfolioExperience } from "@/components/portfolio/PortfolioExperience";
import { getAuthOptions } from "@/lib/auth-options";
import { loadPortfolioData } from "@/lib/portfolio-data";
import { reportApiError } from "@/components/resume/common/api-helpers";

interface IPortfolioProps {
    forExport: boolean
    isAdmin: boolean
    portfolioExps: IPortfolioExperience[]
    photosList: string[]
}

type PortfolioPageProps = IPortfolioProps & { unavailable?: boolean };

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

const PdfDownloadButtonSingle = () => {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <a
      href="/portfolio.pdf"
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

export default function Portfolio( props: PortfolioPageProps ) {
    if (props.unavailable) {
        return <p>The portfolio is temporarily unavailable. Please try again later.</p>;
    }
    return <PortfolioView {...props} />;
}

function PortfolioView( props: IPortfolioProps ) {
    const [editModeEnabled, setEditModeEnabled] = useState(false);
    const [portfolioExps, setPortfolioExps] = useState(props.portfolioExps);
    const [gallery, setGallery] = useState(props.photosList);
  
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

    const addPictureToGallery = (pictureUrl: string) => {
      setGallery([...gallery, pictureUrl]);
    }

    const renderEditPortfolio = () => {
      if (editModeEnabled) {
        return (
          <div 
            className={`${styles.editPortfolio} ${styles.stop}`}
            onClick={() => {
              setEditModeEnabled(false);
            }}
          >
            <Icon icon={faSave} size='xl' />
          </div>
        );
      } else {
        return (
          <div 
            className={`${styles.editPortfolio} ${styles.edit}`}
            onClick={() => {setEditModeEnabled(true)}}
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
            {renderEditPortfolio()}
            <RestButton/>
          </>
        )
      }
      return <></>;
    }

    return (
        <>
            <Head>
                <title>Portfolio{props.forExport ? ' Export' : ''} | Anatolii Tsirkunenko</title>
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
            <div className={`${styles.portfolio} ${props.forExport ? styles.forExport : ''}`} id={styles.root}>
                <div className={styles.head}>
                    <h1>
                        Portfolio
                    </h1>
                    <p>
                        Anatolii Tsirkunenko
                    </p>
                </div>
                <div className={styles.experiences}>
                    {portfolioExps.map((portfolioExp: IPortfolioExperience, idx: number) => (
                        <PortfolioExperience forExport={props.forExport} editModeEnabled={editModeEnabled} isAdmin={props.isAdmin}
                                             portfolioExperience={portfolioExp} key={idx} isLast={idx === (portfolioExps.length - 1)}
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
        const props = await loadPortfolioData(db, { audience: isAdmin ? 'admin' : 'public' });
        props.forExport = false;
        props.isAdmin = isAdmin;
        if (isAdmin) context.res.setHeader('Cache-Control', 'private, no-store');
        return { props: props as PortfolioPageProps };
    } catch (e) {
        console.error(e);
        context.res.statusCode = 503;
        return { props: { unavailable: true } as PortfolioPageProps };
    }
}

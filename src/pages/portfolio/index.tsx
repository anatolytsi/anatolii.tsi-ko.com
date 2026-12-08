import { GetServerSidePropsContext } from "next";
import Head from "next/head";
import { useState } from "react";
import dynamic from "next/dynamic";
import { getServerSession } from "next-auth";
import { getDb } from '@/lib/mongodb';

import styles from './portfolio.module.scss';
import { IPortfolioExperience, PortfolioExperience } from "@/components/portfolio/PortfolioExperience";
import { getAuthOptions } from "@/lib/auth-options";
import { hasPublicPortfolio, loadPortfolioData } from "@/lib/portfolio-data";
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

// The admin's bar, toasts and editor: loaded only for the admin, in the browser (src/components/admin). A failed chunk
// load leaves the page as visitors see it.
const AdminPortfolio = dynamic(() => import('@/components/admin/AdminPortfolio').catch((error) => {
  console.error('Loading the editor failed', error);
  return () => null;
}), { ssr: false });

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

function PortfolioView( props: PortfolioPageProps ) {
    const [editing, setEditing] = useState(false);
    const [firstNow] = useState(() => props.now ?? Date.now());
    const now = props.now ?? firstNow;
    // The export renders the legacy layout until the PDFs are rebuilt (Phase G).
    const showSheet = !props.forExport;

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
          {props.isAdmin && <AdminPortfolio items={props.portfolioExps} now={now} editing={editing} setEditing={setEditing} />}
          {/* Kept mounted while editing: back in view mode the sheet does not fade in a second time. */}
          <div hidden={editing}>
            {hasProjects && <PortfolioTop />}
            <PortfolioSheet items={props.portfolioExps} now={now} onAdd={props.isAdmin ? () => setEditing(true) : undefined} />
          </div>
        </>
      );
    }

    return (
        <>
            {head}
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
                        <PortfolioExperience forExport={props.forExport} editModeEnabled={false} isAdmin={false}
                                             portfolioExperience={portfolioExp} key={portfolioExp.experience._id ?? idx} isLast={idx === (props.portfolioExps.length - 1)}
                                             gallery={props.photosList} addPictureToGallery={() => {}} />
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

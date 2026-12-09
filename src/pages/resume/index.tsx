import { useState } from 'react';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import type { GetServerSidePropsContext } from 'next';
import { getServerSession } from 'next-auth';

import { CvSheet, CvTop } from '@/components/cv/CvSheet';
import { StatusSheet } from '@/components/common/StatusSheet';
import { getAuthOptions } from '@/lib/auth-options';
import type { IResumeProps } from '@/lib/cv-types';
import { getDb } from '@/lib/mongodb';
import { onePagePages } from '@/lib/pdf-fit';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { loadResumeData } from '@/lib/resume-data';

/** `now`: the server's clock, so durations hydrate to the same text. */
type ResumePageProps = IResumeProps & {
  unavailable?: boolean; now?: number; hasPortfolio?: boolean;
  /** Admin only: pages of the last one-page PDF of this content (src/lib/pdf-fit.ts); null if not rendered yet. */
  onePagePdfPages?: number | null;
};

// The admin's bar, toasts and editor: loaded only for the admin, in the browser (src/components/admin).
// A failed chunk load (e.g. a tab open across a deploy) leaves the page as visitors see it instead of breaking it.
const AdminCv = dynamic(() => import('@/components/admin/AdminCv').catch((error) => {
  console.error('Loading the editor failed', error);
  return () => null;
}), { ssr: false });

/** The CV page (reviews/ui-design.md §4); the PDFs print the same sheet (src/lib/page-exports.tsx). */
export default function Resume(props: ResumePageProps) {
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

function ResumeView(props: ResumePageProps) {
  const [editing, setEditing] = useState(false);
  const [firstNow] = useState(() => props.now ?? Date.now());
  const now = props.now ?? firstNow;
  return (
    <>
      <Head>
        <title>{`${props.personalInfo?.fullName || 'Anatolii Tsirkunenko'} · CV`}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="author" content="Anatolii Tsirkunenko"/>
        <meta name="description" content="Software Developer with Embedded and Web experience"/>
        <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
        <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {props.isAdmin && (
        <AdminCv data={props} now={now} editing={editing} setEditing={setEditing} onePagePdfPages={props.onePagePdfPages} />
      )}
      {/* Kept mounted while editing: back in view mode the sheet does not fade in a second time. */}
      <div hidden={editing}><CvTop /><CvSheet data={props} now={now} /></div>
    </>
  );
}

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    const session = await getServerSession(context.req, context.res, getAuthOptions());
    const isAdmin = session?.user?.role === 'admin';
    const db = await getDb();
    const [data, hasPortfolio] = await Promise.all([
      loadResumeData(db, { audience: isAdmin ? 'admin' : 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
    ]);
    const props: ResumePageProps = { ...data, hasPortfolio, isAdmin, now: Date.now() };
    if (isAdmin) {
      context.res.setHeader('Cache-Control', 'private, no-store');
      props.onePagePdfPages = onePagePages() ?? null;
    }
    return { props };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as ResumePageProps };
  }
};

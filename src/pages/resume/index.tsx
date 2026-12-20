import { useState } from 'react';
import dynamic from 'next/dynamic';
import Head from 'next/head';
import type { GetServerSidePropsContext } from 'next';
import { getServerSession } from 'next-auth';

import { SeoHead } from '@/components/common/SeoHead';
import { CvSheet, CvTop } from '@/components/cv/CvSheet';
import { StatusSheet } from '@/components/common/StatusSheet';
import { getAuthOptions } from '@/lib/auth-options';
import type { IResumeProps } from '@/lib/cv-types';
import { getDb } from '@/lib/mongodb';
import { ogPreview, type OgPreview } from '@/lib/og-image';
import { pageSession, type PageSession } from '@/lib/page-session';
import { onePageLeftOut, onePagePages } from '@/lib/pdf-fit';
import { buildPersonJsonLd } from '@/lib/person-jsonld';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { loadResumeData } from '@/lib/resume-data';
import { siteOrigin } from '@/lib/site-origin';

/** `now`: the server's clock, so durations hydrate to the same text. */
type ResumePageProps = IResumeProps & {
  unavailable?: boolean; now?: number; hasPortfolio?: boolean; site?: string; preview?: OgPreview | null;
  /** Taken by _app for SessionProvider; the page itself does not get it. */
  session?: PageSession | null;
  /** Admin only: pages of the last one-page PDF of this content (src/lib/pdf-fit.ts); null if not rendered yet. */
  onePagePdfPages?: number | null;
  onePagePdfLeftOut?: string[] | null;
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
  const name = props.personalInfo?.fullName?.trim() || 'Anatolii Tsirkunenko';
  const [editing, setEditing] = useState(false);
  const [firstNow] = useState(() => props.now ?? Date.now());
  const now = props.now ?? firstNow;
  return (
    <>
      <SeoHead title={`CV · ${name}`} path="/resume" site={props.site}
               description="Curriculum vitae: experience, projects, education and skills of an embedded and cellular software engineer in Munich."
               image={props.personalInfo?.photoSrc} preview={props.preview} imageAlt={`Portrait of ${name}`}
               jsonLd={buildPersonJsonLd(props, { site: props.site ?? '', now, locality: true })} />
      {props.isAdmin && (
        <AdminCv data={props} now={now} editing={editing} setEditing={setEditing} onePagePdfPages={props.onePagePdfPages}
                  onePagePdfLeftOut={props.onePagePdfLeftOut} />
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
    const props: ResumePageProps = { ...data, hasPortfolio, isAdmin, now: Date.now(), site: siteOrigin(), session: pageSession(session) };
    props.preview = await ogPreview(data.personalInfo?.photoSrc);
    if (session) context.res.setHeader('Cache-Control', 'private, no-store');
    if (isAdmin) {
      props.onePagePdfPages = onePagePages() ?? null;
      props.onePagePdfLeftOut = onePageLeftOut();
    }
    return { props };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as ResumePageProps };
  }
};

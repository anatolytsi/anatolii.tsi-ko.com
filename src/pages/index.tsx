import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { GetServerSidePropsContext } from 'next';
import { getServerSession } from 'next-auth';

import { SeoHead } from '@/components/common/SeoHead';
import { StatusSheet } from '@/components/common/StatusSheet';
import { HomePage } from '@/components/home/HomePage';
import { DEFAULT_HOME_CONTENT, SITE_DESCRIPTION, type HomeContent } from '@/content/home';
import { getAuthOptions } from '@/lib/auth-options';
import type { IResumeProps } from '@/lib/cv-types';
import { loadHomeContent } from '@/lib/home-content';
import { getDb } from '@/lib/mongodb';
import { pageSession } from '@/lib/page-session';
import { buildPersonJsonLd } from '@/lib/person-jsonld';
import { loadResumeData } from '@/lib/resume-data';
import { ogPreview, type OgPreview } from '@/lib/og-image';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { siteOrigin } from '@/lib/site-origin';

/** `now`: the server's clock, which decides the current job. `home` holds hidden cards for the admin only. */
type HomeProps = {
  data?: IResumeProps; home?: HomeContent; isAdmin?: boolean; site?: string; now?: number; preview?: OgPreview | null;
};

// The admin's bar, toasts and editor: loaded only for the admin, in the browser (as on /resume).
const AdminHome = dynamic(() => import('@/components/admin/AdminHome').catch((error) => {
  console.error('Loading the editor failed', error);
  return () => null;
}), { ssr: false });

/** Home (reviews/ui-design.md §4): a short first impression; the CV is on /resume. Public CV data for everyone. */
export default function Home({ data, home, isAdmin, site = '', now = 0, preview }: HomeProps) {
  const [editing, setEditing] = useState(false);
  const name = data?.personalInfo?.fullName?.trim() || 'Anatolii Tsirkunenko';
  return (
    <>
      <SeoHead title={`${name} · Cellular Software Engineer`} description={SITE_DESCRIPTION} path="/" site={site}
               image={data?.personalInfo?.photoSrc} preview={preview} imageAlt={`Portrait of ${name}`}
               jsonLd={data && buildPersonJsonLd(data, { site, now })} />
      {data && home ? (
        <>
          {isAdmin && <AdminHome data={data} content={home} now={now} editing={editing} setEditing={setEditing} />}
          <div hidden={editing}><HomePage data={data} content={home} now={now} /></div>
        </>
      ) : (
        <StatusSheet title="The site is unavailable right now">
          Please try again in a few minutes. The CV as a PDF may still work: <a href="/resume.pdf">download it</a>.
        </StatusSheet>
      )}
    </>
  );
}

/** For the Navbar and the editor. A failure leaves the client to fetch it: the page still renders, as for visitors. */
const readSession = async ({ req, res }: GetServerSidePropsContext) => {
  try {
    return pageSession(await getServerSession(req, res, getAuthOptions()));
  } catch (e) {
    console.error(e);
    return undefined;
  }
};

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    // Who asks is decided first: only the admin's request reads hidden cards. The CV data stays public.
    const session = await readSession(context);
    const isAdmin = session?.user.role === 'admin';
    const db = await getDb();
    const [data, hasPortfolio, home] = await Promise.all([
      loadResumeData(db, { audience: 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
      // Unreadable: the defaults, and no editor (it would take them for "nothing stored yet").
      loadHomeContent(db, { audience: isAdmin ? 'admin' : 'public' }).catch((e) => { console.error(e); return null; }),
    ]);
    const preview = await ogPreview(data.personalInfo?.photoSrc);
    if (session) context.res.setHeader('Cache-Control', 'private, no-store');
    return {
      props: {
        data, home: home ?? DEFAULT_HOME_CONTENT, hasPortfolio, now: Date.now(), site: siteOrigin(), preview,
        ...(isAdmin && home && { isAdmin }), ...(session !== undefined && { session }),
      },
    };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: {} };
  }
};

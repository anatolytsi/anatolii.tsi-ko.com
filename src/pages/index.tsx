import type { GetServerSidePropsContext } from 'next';
import { getServerSession } from 'next-auth';

import { SeoHead } from '@/components/common/SeoHead';
import { StatusSheet } from '@/components/common/StatusSheet';
import { HomePage } from '@/components/home/HomePage';
import { DEFAULT_HOME_CONTENT, SITE_DESCRIPTION } from '@/content/home';
import { getAuthOptions } from '@/lib/auth-options';
import type { IResumeProps } from '@/lib/cv-types';
import { getDb } from '@/lib/mongodb';
import { pageSession } from '@/lib/page-session';
import { buildPersonJsonLd } from '@/lib/person-jsonld';
import { loadResumeData } from '@/lib/resume-data';
import { ogPreview, type OgPreview } from '@/lib/og-image';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { siteOrigin } from '@/lib/site-origin';

/** `now`: the server's clock, which decides the current job. */
type HomeProps = { data?: IResumeProps; site?: string; now?: number; preview?: OgPreview | null };

/** Home (reviews/ui-design.md §4): a short first impression; the CV is on /resume. Public data for everyone. */
export default function Home({ data, site = '', now = 0, preview }: HomeProps) {
  const name = data?.personalInfo?.fullName?.trim() || 'Anatolii Tsirkunenko';
  return (
    <>
      <SeoHead title={`${name} · Software engineer`} description={SITE_DESCRIPTION} path="/" site={site}
               image={data?.personalInfo?.photoSrc} preview={preview} imageAlt={`Portrait of ${name}`}
               jsonLd={data && buildPersonJsonLd(data, { site, now })} />
      {data ? (
        <HomePage data={data} now={now} content={DEFAULT_HOME_CONTENT} />
      ) : (
        <StatusSheet title="The site is unavailable right now">
          Please try again in a few minutes. The CV as a PDF may still work: <a href="/resume.pdf">download it</a>.
        </StatusSheet>
      )}
    </>
  );
}

/** For the Navbar only (the data stays public). A failure leaves the client to fetch it: the page still renders. */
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
    const db = await getDb();
    const [data, hasPortfolio, session] = await Promise.all([
      loadResumeData(db, { audience: 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
      readSession(context),
    ]);
    const preview = await ogPreview(data.personalInfo?.photoSrc);
    if (session) context.res.setHeader('Cache-Control', 'private, no-store');
    return { props: { data, hasPortfolio, now: Date.now(), site: siteOrigin(), preview, ...(session !== undefined && { session }) } };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: {} };
  }
};

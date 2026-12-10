import type { GetServerSidePropsContext } from 'next';

import { SeoHead } from '@/components/common/SeoHead';
import { StatusSheet } from '@/components/common/StatusSheet';
import { HomePage } from '@/components/home/HomePage';
import { SITE_DESCRIPTION } from '@/content/home';
import type { IResumeProps } from '@/lib/cv-types';
import { getDb } from '@/lib/mongodb';
import { loadResumeData } from '@/lib/resume-data';
import { ogPreview, type OgPreview } from '@/lib/og-image';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { siteOrigin } from '@/lib/site-origin';

type HomeProps = { data?: IResumeProps; site?: string; preview?: OgPreview | null };

/** Home (reviews/ui-design.md §4): a short first impression; the CV is on /resume. Public data for everyone. */
export default function Home({ data, site = '', preview }: HomeProps) {
  const name = data?.personalInfo?.fullName?.trim() || 'Anatolii Tsirkunenko';
  return (
    <>
      <SeoHead title={`${name} · Software engineer`} description={SITE_DESCRIPTION} path="/" site={site}
               image={data?.personalInfo?.photoSrc} preview={preview} imageAlt={`Portrait of ${name}`} />
      {data ? (
        <HomePage data={data} />
      ) : (
        <StatusSheet title="The site is unavailable right now">
          Please try again in a few minutes. The CV as a PDF may still work: <a href="/resume.pdf">download it</a>.
        </StatusSheet>
      )}
    </>
  );
}

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    const db = await getDb();
    const [data, hasPortfolio] = await Promise.all([
      loadResumeData(db, { audience: 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
    ]);
    const preview = await ogPreview(data.personalInfo?.photoSrc);
    return { props: { data, hasPortfolio, site: siteOrigin(), preview } };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: {} };
  }
};

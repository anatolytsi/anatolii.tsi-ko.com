import Head from 'next/head';
import type { GetServerSidePropsContext } from 'next';
import { useState } from 'react';

import { StatusSheet } from '@/components/common/StatusSheet';
import { CvSheet } from '@/components/cv/CvSheet';
import { HomeIntro } from '@/components/home/HomeIntro';
import type { IResumeProps } from '@/components/resume/common';
import { getDb } from '@/lib/mongodb';
import { loadResumeData } from '@/lib/resume-data';
import { hasPublicPortfolio } from '@/lib/portfolio-data';

/** `now`: the server's clock, so the dates hydrate to the same text. */
type HomeProps = { data?: IResumeProps; now?: number };

/** Home (reviews/ui-design.md §4): the intro, then the one-page CV on the same sheet. Public data for everyone. */
export default function Home({ data, now: serverNow }: HomeProps) {
  const [firstNow] = useState(() => serverNow ?? Date.now());
  const now = serverNow ?? firstNow;
  const name = data?.personalInfo?.fullName?.trim() || 'Anatolii Tsirkunenko';
  return (
    <>
      <Head>
        <title>{name}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="author" content={name} />
        <meta name="description" content="Software Developer with Embedded and Web experience"/>
        <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
        <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {data ? (
        <CvSheet data={data} now={now} variant="onePage" intro={<HomeIntro info={data.personalInfo} />} />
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
    return { props: { data, now: Date.now(), hasPortfolio } };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: {} };
  }
};

import type { GetServerSidePropsContext } from 'next';
import Head from 'next/head';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { getServerSession } from 'next-auth';

import { StatusSheet } from '@/components/common/StatusSheet';
import { PortfolioSheet, PortfolioTop, publicProjects } from '@/components/portfolio/PortfolioSheet';
import { getAuthOptions } from '@/lib/auth-options';
import { getDb } from '@/lib/mongodb';
import { hasPublicPortfolio, loadPortfolioData, type IPortfolioData } from '@/lib/portfolio-data';

type PortfolioPageProps = IPortfolioData & { unavailable?: boolean; now?: number; hasPortfolio?: boolean };

// The admin's bar, toasts and editor: loaded only for the admin, in the browser (src/components/admin). A failed chunk
// load leaves the page as visitors see it.
const AdminPortfolio = dynamic(() => import('@/components/admin/AdminPortfolio').catch((error) => {
  console.error('Loading the editor failed', error);
  return () => null;
}), { ssr: false });

/** The portfolio page (reviews/ui-design.md §4); the PDF prints the same sheet (src/lib/page-exports.tsx). */
export default function Portfolio(props: PortfolioPageProps) {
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

function PortfolioView(props: PortfolioPageProps) {
  const [editing, setEditing] = useState(false);
  const [firstNow] = useState(() => props.now ?? Date.now());
  const now = props.now ?? firstNow;
  const hasProjects = publicProjects(props.portfolioExps, now).length > 0;
  return (
    <>
      <Head>
        <title>Portfolio · Anatolii Tsirkunenko</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="author" content="Anatolii Tsirkunenko"/>
        <meta name="description" content="Software Developer with Embedded and Web experience"/>
        <meta name="keywords" content="software, developer, embedded, web, bms, c, python, can, iso26262, react, rtos, django"/>
        <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      {props.isAdmin && <AdminPortfolio items={props.portfolioExps} now={now} editing={editing} setEditing={setEditing} />}
      {/* Kept mounted while editing: back in view mode the sheet does not fade in a second time. */}
      <div hidden={editing}>
        {hasProjects && <PortfolioTop />}
        <PortfolioSheet items={props.portfolioExps} now={now} onAdd={props.isAdmin ? () => setEditing(true) : undefined} />
      </div>
    </>
  );
}

export const getServerSideProps = async (context: GetServerSidePropsContext) => {
  try {
    const session = await getServerSession(context.req, context.res, getAuthOptions());
    const isAdmin = session?.user?.role === 'admin';
    const db = await getDb();
    const [data, hasPortfolio] = await Promise.all([
      loadPortfolioData(db, { audience: isAdmin ? 'admin' : 'public' }),
      hasPublicPortfolio(db).catch((e) => { console.error(e); return false; }),
    ]);
    if (isAdmin) context.res.setHeader('Cache-Control', 'private, no-store');
    const props: PortfolioPageProps = { ...data, isAdmin, now: Date.now(), hasPortfolio };
    return { props };
  } catch (e) {
    console.error(e);
    context.res.statusCode = 503;
    return { props: { unavailable: true } as PortfolioPageProps };
  }
};

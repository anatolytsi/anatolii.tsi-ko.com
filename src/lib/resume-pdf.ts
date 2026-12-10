import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth';
import { getAuthOptions } from '@/lib/auth-options';
import type { ExportKey } from '@/lib/export-service';
import { renderPortfolioPdf, renderResumePdf } from '@/lib/page-exports';
import { getDb } from '@/lib/mongodb';
import { pdfStatusPage, sendPdfExport, sendStatusPage } from '@/lib/pdf-response';
import { hasPublicPortfolio } from '@/lib/portfolio-data';

/**
 * Sends the résumé as a PDF download.
 *
 * Anonymous visitors get the public export, which is cached and rate-limited per client. A logged-in admin gets the
 * same public content plus private contact details (the phone number). The admin's export uses separate cache keys
 * and `Cache-Control: private, no-store`, so it is never served to anyone else.
 */
export const sendResumePdf = async (req: NextApiRequest, res: NextApiResponse, singlePage: boolean): Promise<void> => {
  const session = await getServerSession(req, res, getAuthOptions());
  const forOwner = session?.user?.role === 'admin';
  const key: ExportKey = singlePage
    ? (forOwner ? 'resume:single:owner' : 'resume:single')
    : (forOwner ? 'resume:full:owner' : 'resume:full');
  await sendPdfExport(req, res, {
    key,
    render: () => renderResumePdf(singlePage, forOwner),
    filename: `Anatolii_Tsirkunenko_CV${singlePage ? '_one-page' : ''}.pdf`,
    links: { retry: singlePage ? '/resume-single-page.pdf' : '/resume.pdf', back: '/resume', backLabel: 'Back to the CV' },
    owner: forOwner,
    varyOnCookie: true,
  });
};

/**
 * Sends the portfolio as a PDF download: public content only, the same for every visitor. While no project is public
 * (the nav hides the Portfolio link then), it answers 404 instead of rendering an empty PDF.
 */
export const sendPortfolioPdf = async (req: NextApiRequest, res: NextApiResponse): Promise<void> => {
  // A DB error does not decide "empty": go on, so a cached PDF is still served while the DB is down.
  const empty = await getDb().then(hasPublicPortfolio).then((has) => !has, () => false);
  if (empty) {
    sendStatusPage(res, 404, null, pdfStatusPage('No portfolio yet',
      'There are no published projects yet. The CV is available in the meantime.',
      { back: '/resume', backLabel: 'Go to the CV' }));
    return;
  }
  await sendPdfExport(req, res, {
    key: 'portfolio:full',
    render: renderPortfolioPdf,
    filename: 'Anatolii_Tsirkunenko_Portfolio.pdf',
    links: { retry: '/portfolio.pdf', back: '/portfolio', backLabel: 'Back to the portfolio' },
  });
};

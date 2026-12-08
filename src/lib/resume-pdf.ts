import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth';
import { getAuthOptions } from '@/lib/auth-options';
import type { ExportKey } from '@/lib/export-service';
import { renderPortfolioPdf, renderResumePdf } from '@/lib/page-exports';
import { dateStamp, sendPdfExport } from '@/lib/pdf-response';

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
    filename: `${dateStamp()}_${singlePage ? 'SinglePage_' : ''}Tsirkunenko_CV.pdf`,
    links: { retry: singlePage ? '/resume-single-page.pdf' : '/resume.pdf', back: '/resume', backLabel: 'Back to the CV' },
    owner: forOwner,
    varyOnCookie: true,
  });
};

/** Sends the portfolio as a PDF download: public content only, the same for every visitor. */
export const sendPortfolioPdf = (req: NextApiRequest, res: NextApiResponse): Promise<void> =>
  sendPdfExport(req, res, {
    key: 'portfolio:full',
    render: renderPortfolioPdf,
    filename: `${dateStamp()}_Tsirkunenko_Portfolio.pdf`,
    links: { retry: '/portfolio.pdf', back: '/portfolio', backLabel: 'Back to the portfolio' },
  });

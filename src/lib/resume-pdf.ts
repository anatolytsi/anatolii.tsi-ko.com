import type { GetServerSidePropsContext } from 'next';
import { getServerSession } from 'next-auth';
import { getAuthOptions } from '@/lib/auth-options';
import { allowRequestWithinLimit } from '@/lib/request-rate-limit';
import { ExportBusyError, ExportKey, getExport, isExportCached } from '@/lib/export-service';
import { renderResumePdf } from '@/lib/page-exports';

const dateStamp = () => new Date().toISOString().slice(0, 10).replaceAll('-', '');

/**
 * Sends the résumé as a PDF download.
 *
 * Anonymous visitors get the public export, which is cached and rate-limited per client. A logged-in admin gets the
 * same public content plus private contact details (the phone number). The admin's export uses separate cache keys
 * and `Cache-Control: private, no-store`, so it is never served to anyone else.
 */
export const sendResumePdf = async (context: GetServerSidePropsContext, singlePage: boolean): Promise<void> => {
  const { req, res } = context;
  const session = await getServerSession(req, res, getAuthOptions());
  const forOwner = session?.user?.role === 'admin';
  const key: ExportKey = singlePage
    ? (forOwner ? 'resume:single:owner' : 'resume:single')
    : (forOwner ? 'resume:full:owner' : 'resume:full');

  if (!forOwner && !isExportCached(key) &&
      (!allowRequestWithinLimit(req, 'public-export-minute', 3, 60_000) ||
       !allowRequestWithinLimit(req, 'public-export-hour', 15, 60 * 60_000))) {
    res.setHeader('Retry-After', '60');
    res.statusCode = 429;
    res.end('Too many exports; try again later.');
    return;
  }

  try {
    const buffer = await getExport(key, () => renderResumePdf(singlePage, forOwner));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${dateStamp()}_${singlePage ? 'SinglePage_' : ''}Tsirkunenko_CV.pdf"`);
    if (forOwner) {
      res.setHeader('Cache-Control', 'private, no-store');
    } else {
      // A stale session cookie makes next-auth add a Set-Cookie; never attach one to a publicly cacheable response.
      res.removeHeader('Set-Cookie');
      res.setHeader('Cache-Control', 'public, max-age=300');
      // The response differs for a logged-in admin: keep caches from reusing the public copy for them.
      res.setHeader('Vary', 'Cookie');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buffer);
  } catch (error) {
    if (!(error instanceof ExportBusyError)) throw error;
    res.statusCode = 503;
    res.setHeader('Retry-After', '30');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('PDF export is busy; try again shortly.');
  }
};

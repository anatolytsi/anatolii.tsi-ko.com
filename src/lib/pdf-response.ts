import type { NextApiRequest, NextApiResponse } from 'next';
import { allowRequestWithinLimit } from '@/lib/request-rate-limit';
import { ExportBusyError, ExportKey, getExport, isExportCached } from '@/lib/export-service';

export const dateStamp = () => new Date().toISOString().slice(0, 10).replaceAll('-', '');

/** A cached export costs nothing to serve; only a render is rate-limited per client. */
const allowPublicRender = (req: NextApiRequest, key: ExportKey) =>
  isExportCached(key) ||
  (allowRequestWithinLimit(req, 'public-export-minute', 3, 60_000) &&
   allowRequestWithinLimit(req, 'public-export-hour', 15, 60 * 60_000));

/**
 * Sends an export as a PDF download. `owner: true` marks a response that contains private data: it skips the public
 * rate limit and is sent with `private, no-store`. Every other response is publicly cacheable and never carries a
 * Set-Cookie.
 */
export const sendPdfExport = async (
  req: NextApiRequest,
  res: NextApiResponse,
  { key, render, filename, owner = false, varyOnCookie = false }: {
    key: ExportKey;
    render: () => Promise<Buffer>;
    filename: string;
    owner?: boolean;
    /** The URL serves a different PDF to a logged-in admin. */
    varyOnCookie?: boolean;
  },
): Promise<void> => {
  if (!owner && !allowPublicRender(req, key)) {
    res.setHeader('Retry-After', '60');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.statusCode = 429;
    res.end('Too many exports; try again later.');
    return;
  }

  try {
    const buffer = await getExport(key, render);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    if (owner) {
      res.setHeader('Cache-Control', 'private, no-store');
    } else {
      // A stale session cookie makes next-auth add a Set-Cookie; never attach one to a publicly cacheable response.
      res.removeHeader('Set-Cookie');
      res.setHeader('Cache-Control', 'public, max-age=300');
      // Keep caches from reusing the public copy for a logged-in admin.
      if (varyOnCookie) res.setHeader('Vary', 'Cookie');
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

import type { NextApiRequest, NextApiResponse } from 'next';
import { allowRequestWithinLimit } from '@/lib/request-rate-limit';
import { ExportBusyError, ExportKey, getExport, isExportCached } from '@/lib/export-service';

/** Where the small HTML page sent in place of a PDF points: the PDF URL again, and the page it was downloaded from. */
export type PdfLinks = { retry?: string; back: string; backLabel: string };

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A small page in place of the PDF (busy, rate-limited), styled by public/css/status.css: no inline script or style. */
export const pdfStatusPage = (title: string, lede: string, links: PdfLinks): string => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><link rel="stylesheet" href="/css/status.css"></head>
<body><main class="sheet"><h1>${escapeHtml(title)}</h1><p class="lede">${escapeHtml(lede)}</p>
<p class="lnk">${links.retry ? `<a href="${escapeHtml(links.retry)}">Try again</a>` : ''}<a href="${escapeHtml(links.back)}">${escapeHtml(links.backLabel)}</a></p></main></body></html>
`;

export const sendStatusPage = (res: NextApiResponse, status: number, retryAfter: string | null, html: string) => {
  res.statusCode = status;
  if (retryAfter) res.setHeader('Retry-After', retryAfter);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(html);
};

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
  { key, render, filename, links, owner = false, varyOnCookie = false }: {
    key: ExportKey;
    /** For the page sent when the PDF cannot be served now. */
    links: PdfLinks;
    render: () => Promise<Buffer>;
    filename: string;
    owner?: boolean;
    /** The URL serves a different PDF to a logged-in admin. */
    varyOnCookie?: boolean;
  },
): Promise<void> => {
  if (!owner && !allowPublicRender(req, key)) {
    sendStatusPage(res, 429, '60', pdfStatusPage('Too many downloads',
      'This address has asked for several new PDFs in a short time. Try again in a minute.', links));
    return;
  }

  try {
    const buffer = await getExport(key, render);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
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
    if (error instanceof ExportBusyError) {
      sendStatusPage(res, 503, '30', pdfStatusPage('The PDF is being prepared',
        'Several downloads are running. Try again in a few seconds.', links));
      return;
    }
    if (res.headersSent) throw error;
    // The cause goes to the log only: the visitor gets a readable page instead of raw JSON.
    console.error(error);
    sendStatusPage(res, 500, null, pdfStatusPage('The PDF could not be made',
      'Something went wrong while making the file. Try again in a minute.', links));
  }
};

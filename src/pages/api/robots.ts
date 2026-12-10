import type { NextApiRequest, NextApiResponse } from 'next';

import { createRoute } from '@/lib/api/route';
import { siteOrigin } from '@/lib/site-origin';

const FALLBACK_ORIGIN = 'https://anatolii.tsi-ko.com';

/** Served at /robots.txt, so the Sitemap line follows the deployment's own origin. No `Disallow: /` for a noindex
 *  deployment: crawlers must be able to fetch pages to see the X-Robots-Tag header (src/proxy.ts). */
const robots = (_req: NextApiRequest, res: NextApiResponse<string>) => {
  res.status(200);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(`User-agent: *
# Link previews (og:image) load the portrait from here; the rest of /api stays out.
Allow: /api/resume/file/
Allow: /api/resume/og/
Disallow: /account/*
Disallow: /api/*
Allow: /

Sitemap: ${siteOrigin() || FALLBACK_ORIGIN}/sitemap.xml
`);
};

export default createRoute('robots', { GET: robots, HEAD: robots });

import type { NextApiRequest, NextApiResponse } from 'next';

import { createRoute } from '@/lib/api/route';

import { getDb } from '@/lib/mongodb';
import { hasPublicPortfolio } from '@/lib/portfolio-data';
import { siteOrigin } from '@/lib/site-origin';

const FALLBACK_ORIGIN = 'https://anatolii.tsi-ko.com';

/** Public pages for search engines. /portfolio is listed only once a project is written up. */
const sitemap = async (_req: NextApiRequest, res: NextApiResponse<string>) => {
  const origin = siteOrigin() || FALLBACK_ORIGIN;
  const hasPortfolio = await getDb().then(hasPublicPortfolio).catch((e) => { console.error(e); return false; });
  const urls: [string, string, number][] = [
    ['/', 'monthly', 0.8],
    ['/resume', 'monthly', 1],
    ['/resume.pdf', 'monthly', 0.9],
    ...(hasPortfolio ? [['/portfolio', 'monthly', 0.8] as [string, string, number]] : []),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([path, changefreq, priority]) =>
    `  <url><loc>${origin}${path}</loc><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`).join('\n')}
</urlset>`;
  res.status(200);
  res.setHeader('Content-Type', 'text/xml');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate');
  res.end(xml);
};

// GET and HEAD (monitors, curl -I): anything else gets 405 with Allow. No <lastmod>: the time of the request is not when the content changed.
export default createRoute('sitemap', { GET: sitemap, HEAD: sitemap });

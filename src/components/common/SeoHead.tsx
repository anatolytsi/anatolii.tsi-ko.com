import Head from 'next/head';

import { serializeJsonLd } from '@/lib/person-jsonld';

/**
 * Title, description and link-preview tags (Open Graph, Twitter) for a page. `site` is the canonical origin
 * (src/lib/site-origin.ts); the absolute og:url and og:image need it and are left out without it. `image` is a path
 * on this site (the CV photo).
 */
export function SeoHead({ title, description, path, site = '', image, imageAlt, noindex, jsonLd }: {
  title: string; description: string; path: string; site?: string; image?: string; imageAlt?: string; noindex?: boolean;
  /** schema.org data (src/lib/person-jsonld.ts). A data block, not a script: the CSP does not apply to it. */
  jsonLd?: Record<string, unknown> | null;
}) {
  const picture = site && image && image.startsWith('/') && !image.startsWith('//') ? `${site}${image}` : '';
  return (
    <Head>
      <title>{title}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="author" content="Anatolii Tsirkunenko" />
      <meta name="description" content={description} />
      {site && !noindex && <link rel="canonical" href={`${site}${path}`} />}
      {noindex && <meta name="robots" content="noindex" />}
      <meta property="og:type" content="website" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      {site && <meta property="og:url" content={`${site}${path}`} />}
      {picture && <meta property="og:image" content={picture} />}
      {picture && imageAlt && <meta property="og:image:alt" content={imageAlt} />}
      <meta name="twitter:card" content="summary" />
      <meta name="google-site-verification" content="Bg2kkqcxN64RJ2TRKNBikJO7p4K0vYgD5jgG_HI2JPk" />
      <link rel="icon" href="/favicon.ico" />
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
    </Head>
  );
}

/**
 * schema.org Person for search engines, printed by SeoHead as an `application/ld+json` data block. Pure functions.
 * The input may be the admin's data (/resume), so only public fields are read and the loader's public filters on
 * jobs are applied again here. Never read `phone`.
 */
import { currentJob } from '@/lib/current-role';
import type { IResumeProps } from '@/lib/cv-types';

const webLink = (value: unknown): string | null =>
  typeof value === 'string' && /^https?:\/\//i.test(value.trim()) ? value.trim() : null;

export const buildPersonJsonLd = (
  data: IResumeProps,
  { site, now, locality = false }: {
    /** The canonical origin; without it `url` and `image` are left out. */
    site: string;
    now: number;
    /** Set on pages that show the address. */
    locality?: boolean;
  },
): Record<string, unknown> | null => {
  const info = data.personalInfo;
  const name = info?.fullName?.trim();
  if (!name) return null;
  const jobTitle = info.title?.trim();
  const photo = typeof info.photoSrc === 'string' && /^\/(?!\/)/.test(info.photoSrc) ? info.photoSrc : null;
  const sameAs = [info.websites?.LinkedIn, info.websites?.GitHub].map(webLink).filter(Boolean);
  const job = currentJob(data, now);
  const employer = job?.place?.trim();
  const employerUrl = webLink(job?.placeLink);
  const city = locality ? info.address?.split(',')[0].trim() : '';
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name,
    ...(jobTitle ? { jobTitle } : {}),
    ...(site ? { url: `${site}/` } : {}),
    ...(site && photo ? { image: `${site}${photo}` } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(employer ? { worksFor: { '@type': 'Organization', name: employer, ...(employerUrl ? { url: employerUrl } : {}) } } : {}),
    ...(city ? { address: { '@type': 'PostalAddress', addressLocality: city } } : {}),
  };
};

/** JSON that cannot close its <script> element or open a comment: every `<` (and U+2028/9) is escaped. */
export const serializeJsonLd = (value: unknown): string =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

/**
 * The link-preview picture (og:image): a public résumé image as a JPEG at most 1200 px wide, made on demand and
 * served by /api/resume/og/<name>. Upload names are unique, so a name always means the same bytes. Server only.
 */
import { openPublicImage, readPublicImage } from '@/lib/image-files';
import { processState } from '@/lib/process-state';
import { resizeToWidth } from '@/lib/puppeteerHelper';
import { SAFE_NAME } from '@/lib/serve-image';
import { API_URL, IMAGES_URL } from '@/pages/api/resume/file';

const OG_URL = '/api/resume/og';
const OG_WIDTH = 1200;
const OG_CACHE_MAX = 8;

export type OgJpeg = { bytes: Buffer; width: number; height: number };
/** What the page needs for its meta tags: the preview's URL path and the size of the JPEG served there. */
export type OgPreview = { path: string; width: number; height: number };

const render = async (name: string): Promise<OgJpeg | null> => {
  const image = await readPublicImage(name, IMAGES_URL);
  if (!image) return null;
  try {
    const { data, info } = await resizeToWidth(image.bytes, OG_WIDTH)
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data, width: info.width, height: info.height };
  } catch {
    console.error(`Preview image resize failed for ${name}`);
    return null;
  }
};

/** Is there such an image? Cheap (reads the first bytes only), so unknown names cost nothing further. */
const exists = async (name: string) => {
  const found = await openPublicImage(name, IMAGES_URL);
  found?.stream.destroy();
  return found !== null;
};

// The endpoint is anonymous: one resize at a time (each holds the original and decodes up to 20 MP), and unknown or
// broken names never take a place in the cache.
const state = () => processState('og-image', () => ({
  cache: new Map<string, OgJpeg>(),
  pending: new Map<string, Promise<OgJpeg | null>>(),
  queue: Promise.resolve() as Promise<unknown>,
}));

const make = async (name: string): Promise<OgJpeg | null> => {
  if (!(await exists(name))) return null;
  const og = state();
  const turn = og.queue.then(() => render(name));
  og.queue = turn.catch(() => null);
  const jpeg = await turn;
  if (jpeg) {
    og.cache.set(name, jpeg);
    while (og.cache.size > OG_CACHE_MAX) og.cache.delete(og.cache.keys().next().value as string);
  }
  return jpeg;
};

/** The preview JPEG of a public résumé image, or null if there is no such image or it cannot be decoded. */
export const ogJpeg = (name: string): Promise<OgJpeg | null> => {
  if (!SAFE_NAME.test(name)) return Promise.resolve(null);
  const { cache, pending } = state();
  const cached = cache.get(name);
  if (cached) return Promise.resolve(cached);
  // Concurrent requests for one image share a single resize.
  let work = pending.get(name);
  if (!work) {
    work = make(name).finally(() => pending.delete(name));
    pending.set(name, work);
  }
  return work;
};

/**
 * The preview of an uploaded résumé photo URL; null for any other source (the page then links the source itself).
 * The sizes are remembered apart from the JPEG cache: only page renders fill this (with the admin's photo), so
 * anonymous requests for other images cannot make a page wait for a resize again.
 */
export const ogPreview = async (photoSrc: unknown): Promise<OgPreview | null> => {
  if (typeof photoSrc !== 'string' || !photoSrc.startsWith(`${API_URL}/`)) return null;
  const sizes = processState('og-page-sizes', () => new Map<string, OgPreview>());
  const name = photoSrc.slice(API_URL.length + 1);
  const known = sizes.get(name);
  if (known) return known;
  const jpeg = await ogJpeg(name);
  if (!jpeg) return null;
  const preview = { path: `${OG_URL}/${name}`, width: jpeg.width, height: jpeg.height };
  sizes.set(name, preview);
  while (sizes.size > OG_CACHE_MAX) sizes.delete(sizes.keys().next().value as string);
  return preview;
};

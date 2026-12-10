/**
 * The link-preview picture (og:image): a public résumé image as a JPEG at most 1200 px wide, made on demand and
 * served by /api/resume/og/<name>. Upload names are unique, so a name always means the same bytes. Server only.
 */
import { readPublicImage } from '@/lib/image-files';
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

/** The preview JPEG of a public résumé image, or null if there is no such image or it cannot be decoded. */
export const ogJpeg = (name: string): Promise<OgJpeg | null> => {
  if (!SAFE_NAME.test(name)) return Promise.resolve(null);
  // Promises are cached, so concurrent requests for one image share a single resize.
  const cache = processState('og-image-cache', () => new Map<string, Promise<OgJpeg | null>>());
  let entry = cache.get(name);
  if (!entry) {
    entry = render(name);
    cache.set(name, entry);
    while (cache.size > OG_CACHE_MAX) cache.delete(cache.keys().next().value as string);
    void entry.then((result) => { if (!result) cache.delete(name); });
  }
  return entry;
};

/** The preview of an uploaded résumé photo URL; null for any other source (the page then links the source itself). */
export const ogPreview = async (photoSrc: unknown): Promise<OgPreview | null> => {
  if (typeof photoSrc !== 'string' || !photoSrc.startsWith(`${API_URL}/`)) return null;
  const name = photoSrc.slice(API_URL.length + 1);
  const jpeg = await ogJpeg(name);
  return jpeg && { path: `${OG_URL}/${name}`, width: jpeg.width, height: jpeg.height };
};

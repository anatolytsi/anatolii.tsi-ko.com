// Responsive image variants, made at upload time (no runtime optimizer). Pure helpers: safe to import from the client.
// An upload is stored as `media-<id>-<width>w.<ext>`, so its URL carries its true width, and gets WebP variants
// `media-<id>-<width>w.<ext>.w<variant>.webp` for each VARIANT_WIDTHS entry below that width. The srcset then lists
// only files whose `w` descriptor is their real width. Older uploads carry no width and get no srcset.

export const VARIANT_WIDTHS = [200, 400, 800, 1600] as const;

const SOURCE_RE = /^[A-Za-z0-9._-]+-(\d{1,5})w\.(?:jpe?g|png|webp)$/i;
const VARIANT_RE = /^([A-Za-z0-9._-]+\.(?:jpe?g|png|webp))\.w(\d{1,5})\.webp$/i;
const PUBLIC_IMAGE_URL_RE = /^(\/api\/(?:resume|portfolio)\/file\/)([A-Za-z0-9._-]{1,200})$/;

/** `media-x.jpg` with width 1200 becomes `media-x-1200w.jpg`. */
export const widthTaggedName = (name: string, width: number): string =>
  name.replace(/(\.[A-Za-z0-9]+)$/, `-${width}w$1`);

/** The true width of a width-tagged original, or null for anything else (variants included). */
export const sourceWidth = (name: string): number | null => {
  if (VARIANT_RE.test(name)) return null;
  const match = SOURCE_RE.exec(name);
  const width = match ? Number(match[1]) : 0;
  return width > 0 ? width : null;
};

/** The variant widths made for an original of the given width: only those smaller than it. */
export const variantWidthsFor = (width: number): number[] => VARIANT_WIDTHS.filter((variant) => variant < width);

export const variantName = (name: string, width: number): string => `${name}.w${width}.webp`;

export const parseVariantName = (name: string): { original: string; width: number } | null => {
  const match = VARIANT_RE.exec(name);
  if (!match) return null;
  const width = Number(match[2]);
  return (VARIANT_WIDTHS as readonly number[]).includes(width) ? { original: match[1], width } : null;
};

/** The `srcset` for an uploaded résumé or portfolio image URL, or undefined when it has no variants. */
export const imageSrcSet = (src: unknown): string | undefined => {
  if (typeof src !== 'string' || src.includes('..')) return undefined;
  const match = PUBLIC_IMAGE_URL_RE.exec(src);
  const width = match ? sourceWidth(match[2]) : null;
  if (!match || !width) return undefined;
  const widths = variantWidthsFor(width);
  if (!widths.length) return undefined;
  return [...widths.map((variant) => `${match[1]}${variantName(match[2], variant)} ${variant}w`), `${src} ${width}w`]
    .join(', ');
};

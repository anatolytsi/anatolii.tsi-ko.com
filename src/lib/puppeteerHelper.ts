import { createHash } from 'crypto';
import fs from "fs";
import { mkdtemp, rm } from "fs/promises";
import os from "os";
import path from "path";
import puppeteer, { Browser, Page, Viewport } from 'puppeteer-core';
import sharp from 'sharp';
import { readPublicImage, type PublicImage } from '@/lib/image-files';
import { processState } from '@/lib/process-state';

const IMG_RE = /<img\b[^>]*?\bsrc="([^"]+)"/gi;
const OVERALL_TIMEOUT_MS = 45_000;

const IMG_TAG_RE = /<img\b[^>]*>/gi;
const IMAGE_PRELOAD_RE = /<link\b(?=[^>]*\brel="preload")(?=[^>]*\bas="image")[^>]*>/gi;
const RESPONSIVE_ATTR_RE = /\s(?:srcset|sizes)="[^"]*"/gi; // React writes `srcSet`

const PDF_IMAGE_WIDTH = 640; // the photo prints at about 128 CSS px; 640 px keeps it sharp at 5x
const PDF_IMAGE_CACHE_MAX = 32;
// Same input limits as uploads (src/lib/uploaded-image.ts): an oversized file throws and the original is used.
const SHARP_INPUT = { limitInputPixels: 20_000_000, failOn: 'error' } as const;

/** An upright (EXIF-rotated) copy of the image at most `width` px wide, as a sharp pipeline. */
export const resizeToWidth = (bytes: Buffer, width: number) =>
    sharp(bytes, SHARP_INPUT).rotate().resize({ width, withoutEnlargement: true });

/** Shrinks a large raster image for the PDF: the original can be several MB of pixels printed at 128 px. */
export const shrinkForPdf = async (name: string, image: PublicImage): Promise<PublicImage> => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.mime)) return image;
    const cache = processState('pdf-image-cache', () => new Map<string, PublicImage>());
    const key = `${name}:${createHash('sha1').update(image.bytes).digest('hex').slice(0, 16)}`;
    const cached = cache.get(key);
    if (cached) return cached;
    let result = image;
    try {
        const meta = await sharp(image.bytes, SHARP_INPUT).metadata();
        if (meta.width && meta.width > PDF_IMAGE_WIDTH) {
            const resized = resizeToWidth(image.bytes, PDF_IMAGE_WIDTH);
            result = meta.hasAlpha
                ? { bytes: await resized.png().toBuffer(), mime: 'image/png' }
                : { bytes: await resized.jpeg({ quality: 85, mozjpeg: true }).toBuffer(), mime: 'image/jpeg' };
        }
    } catch {
        console.error(`PDF image resize failed for ${name}`);
        return image;
    }
    cache.set(key, result);
    while (cache.size > PDF_IMAGE_CACHE_MAX) cache.delete(cache.keys().next().value as string);
    return result;
};

export const inlineImages = async (html: string, imageUrl: string, imagesPath: string): Promise<string> => {
    // The export inlines `src` only, so drop `srcset`/`sizes` to keep Chromium on the inlined original.
    html = html.replace(IMG_TAG_RE, (tag) => tag.replace(RESPONSIVE_ATTR_RE, ''));
    // React adds image preloads for responsive images; the export loads no URLs, so they go too.
    html = html.replace(IMAGE_PRELOAD_RE, '');
    const replacements = new Map<string, string>();
    for (const match of html.matchAll(IMG_RE)) {
        const src = match[1];
        if (replacements.has(src)) continue;
        let replacement = '';
        if (src.startsWith(`${imageUrl}/`)) {
            const basename = src.slice(imageUrl.length + 1).split(/[?#]/)[0];
            const original = await readPublicImage(basename, imagesPath);
            const image = original && await shrinkForPdf(basename, original);
            if (image) replacement = `data:${image.mime};base64,${image.bytes.toString('base64')}`;
        }
        replacements.set(src, replacement);
    }
    // An image that cannot be inlined is left out: the renderer would only draw its alt text in a broken-image box.
    return html.replace(IMG_TAG_RE, (tag) => {
        const src = /\bsrc="([^"]+)"/.exec(tag)?.[1];
        const data = src ? replacements.get(src) : undefined;
        return data ? tag.replace(`src="${src}"`, `src="${data}"`) : '';
    });
};

/**
 * Opens `html` (self-contained: only data: URLs load, JavaScript off) in a fresh Chromium and runs `callback` on the
 * page, within OVERALL_TIMEOUT_MS.
 */
export const withChromium = async (html: string, callback: (page: Page) => Promise<void>,
                                   { viewport = { width: 0, height: 0 }, media }: { viewport?: Viewport; media: 'screen' | 'print' }) => {
    const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'chromium-'));
    const env: Record<string, string> = {};
    for (const name of ['PATH', 'HOME', 'TZ', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME']) {
        const value = process.env[name];
        if (value !== undefined) env[name] = value;
    }
    let browser: Browser | undefined;
    let timer: NodeJS.Timeout | undefined;
    try {
        browser = await puppeteer.launch({
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium-browser',
            headless: true,
            userDataDir,
            args: [
                '--disable-dev-shm-usage',
                '--no-first-run',
                '--disable-gpu',
                ...(process.env.CHROMIUM_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),
            ],
            env,
        });
        const launched = browser;
        const work = (async () => {
            const page = await launched.newPage();
            await page.setRequestInterception(true);
            page.on('request', (request) => {
                const url = request.url();
                if (url === 'about:blank' || url.startsWith('data:')) {
                    void request.continue();
                } else {
                    void request.abort('blockedbyclient');
                }
            });
            await page.setJavaScriptEnabled(false);
            await page.emulateMediaType(media);
            if (viewport.width && viewport.height) {
                await page.setViewport(viewport);
            }
            await page.setContent(html, { waitUntil: "load", timeout: 30000 });
            await callback(page);
        })();
        work.catch(() => {});
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                launched.process()?.kill('SIGKILL');
                reject(new Error('Chromium render timed out'));
            }, OVERALL_TIMEOUT_MS);
        });
        await Promise.race([work, timeout]);
    } finally {
        if (timer) clearTimeout(timer);
        await browser?.close().catch(() => {});
        await rm(userDataDir, { recursive: true, force: true });
    }
}

/** Pages in a PDF Chromium wrote: its page objects (`/Type /Page`, not `/Pages`). */
export const countPdfPages = (pdf: Uint8Array): number =>
    (Buffer.from(pdf).toString('latin1').match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;

/** One printed document: the PDF and its page count. */
export type Printed = { pdf: Buffer; pages: number };

/**
 * Prints self-contained documents (src/lib/print-document.ts) as a browser prints them: print media, the CSS page
 * size and margins, backgrounds, after the fonts have loaded; tagged, so the text has a structure and a language.
 * `work` may also take a picture of a document in print styles (the admin's preview): both share one Chromium, and the
 * whole session stays within OVERALL_TIMEOUT_MS.
 */
type Shoot = (html: string, width: number) => Promise<Buffer>;
export const printSession = async <T>(work: (print: (html: string) => Promise<Printed>, shoot: Shoot) => Promise<T>): Promise<T> => {
    let result: { value: T } | undefined;
    await withChromium('<!DOCTYPE html><html lang="en"></html>', async (page) => {
        const print = async (html: string): Promise<Printed> => {
            await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: false }));
            const pages = countPdfPages(pdf);
            if (pages < 1) throw new Error('Could not count the pages of the rendered PDF');
            return { pdf, pages };
        };
        /** The whole document as one PNG, `width` CSS px wide at 1.5x, however many pages it prints on. */
        const shoot: Shoot = async (html, width) => {
            await page.setViewport({ width, height: 1000, deviceScaleFactor: 1.5 });
            await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            return Buffer.from(await page.screenshot({ type: 'png', fullPage: true }));
        };
        result = { value: await work(print, shoot) };
    }, { media: 'print' });
    if (!result) throw new Error('Chromium produced no PDF');
    return result.value;
};

export const printPdf = (html: string): Promise<Printed> => printSession((print) => print(html));

import fs from "fs";
import { mkdtemp, rm } from "fs/promises";
import os from "os";
import path from "path";
import { renderToStaticMarkup } from 'react-dom/server';
import puppeteer, { Browser, Page, Viewport } from 'puppeteer-core';
import { readPublicImage } from '@/lib/image-files';

const IMG_RE = /<img\b[^>]*?\bsrc="([^"]+)"/g;
const OVERALL_TIMEOUT_MS = 45_000;

const PATH_FONT_1 = `${process.env.ROOT_DIR || process.cwd()}/public/fonts/calibri.ttf`;
const PATH_FONT_2 = `${process.env.ROOT_DIR || process.cwd()}/public/fonts/calibrib.ttf`;
const HEAD_END_HTML = '</head>';
const CUSTOM_FONT_CLASS_NAME = 'customFont';
const SRC_TO_REPLACE_STR = 'sourceToReplace';
const STYLE_CUSTOM_FONT = `
<style>
.${CUSTOM_FONT_CLASS_NAME} {
    @font-face {
        font-family: 'Tw Cen MT';
        src: ${SRC_TO_REPLACE_STR};
        font-weight: normal;
        font-style: normal;
    }
}
</style>`;
const MAIN_START_HTML = '<main>';
const MAIN_CUSTOM_FONT = `<main class="${CUSTOM_FONT_CLASS_NAME}">`;

const addCustomFont = (html: string): string => {
    html = html.replace(MAIN_START_HTML, MAIN_CUSTOM_FONT);

    let font1 = fs.readFileSync(PATH_FONT_1);
    let font2 = fs.readFileSync(PATH_FONT_2);
    let fontStyle = STYLE_CUSTOM_FONT.replace(SRC_TO_REPLACE_STR, 
        `url(data:application/font-woff2;charset=utf-8;base64,${font1.toString('base64')}),
        url(data:application/font-woff;charset=utf-8;base64,${font2.toString('base64')})`)
    html = html.replace(HEAD_END_HTML, `${fontStyle}\n${HEAD_END_HTML}`);

    return html;
}

const inlineImages = async (html: string, imageUrl: string, imagesPath: string): Promise<string> => {
    const replacements = new Map<string, string>();
    for (const match of html.matchAll(IMG_RE)) {
        const src = match[1];
        if (replacements.has(src)) continue;
        let replacement = '';
        if (src.startsWith(`${imageUrl}/`)) {
            const basename = src.slice(imageUrl.length + 1).split(/[?#]/)[0];
            const image = await readPublicImage(basename, imagesPath);
            if (image) replacement = `data:${image.mime};base64,${image.bytes.toString('base64')}`;
        }
        replacements.set(src, replacement);
    }
    return html.replace(IMG_RE, (whole, src: string) => whole.replace(`src="${src}"`, `src="${replacements.get(src) ?? ''}"`));
};

export const preparePage = async (component: any, imageUrl: string, imagesPath: string, callback: (page: Page) => Promise<void>,
                                  viewport: Viewport = {width: 0, height: 0}) => {
    let html = renderToStaticMarkup(component);
    html = await inlineImages(html, imageUrl, imagesPath);
    html = addCustomFont(html);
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
            await page.emulateMediaType('screen');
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

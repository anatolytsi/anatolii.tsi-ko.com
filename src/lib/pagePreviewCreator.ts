import { Page } from "puppeteer-core";
import { preparePage } from "./puppeteerHelper";
import { getImagePath } from "@/lib/image-files";
import { PAGE_PREVIEW_IMAGES_URL, convertPagePreviewPathToApiUrl } from "@/lib/page-preview-paths";
import { mkdir, rename, rm } from "fs/promises";
import { randomUUID } from "crypto";
import { dirname } from "path";

export const DEFAULT_EXTENSION = 'jpg'

export const createPagePreview = async (component: any, imageUrl: string, imagePath: string, pageName: string) => {
    let apiPath = '';

    const callback = async (page: Page) => {
        let absolutePath = getImagePath(`${pageName}.${DEFAULT_EXTENSION}`, PAGE_PREVIEW_IMAGES_URL);
        await mkdir(dirname(absolutePath), { recursive: true });
        apiPath = convertPagePreviewPathToApiUrl(absolutePath);
        const tmpPath = `${absolutePath}.tmp-${randomUUID()}`;
        try {
            await page.screenshot({ path: tmpPath as `${string}.jpg`, type: 'jpeg' });
            await rename(tmpPath, absolutePath);
        } finally {
            await rm(tmpPath, { force: true });
        }
    }

    await preparePage(component, imageUrl, imagePath, callback, {width: 1280, height: 1527});

    return apiPath;
}

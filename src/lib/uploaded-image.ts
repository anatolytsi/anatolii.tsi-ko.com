import { open, rename, unlink, writeFile } from "fs/promises";
import { basename, dirname, join } from "path";
import type { File } from "formidable";
import sharp, { type Metadata } from "sharp";
import { sourceWidth, VARIANT_WIDTHS, variantName, variantWidthsFor, widthTaggedName } from "@/lib/image-variants";

export type DetectedImageType = { mime: string; signature: (bytes: Buffer) => boolean };
export interface VerifiedUpload {
  files: File[];
}
export interface MediaApiResponse {
  data: { urls: string[] } | null;
  error: string | null;
}

const imageTypes: Record<string, DetectedImageType> = {
  jpg: { mime: "image/jpeg", signature: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  jpeg: { mime: "image/jpeg", signature: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  png: { mime: "image/png", signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  gif: { mime: "image/gif", signature: (bytes) => /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString("ascii")) },
  webp: { mime: "image/webp", signature: (bytes) => bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
};
let activeImageNormalizations = 0;
const MAX_CONCURRENT_IMAGE_NORMALIZATIONS = 2;

export const detectSupportedImageType = (fileName: string, bytes: Buffer): DetectedImageType | null => {
  const extension = fileName.split(".").pop()?.toLowerCase();
  const type = extension ? imageTypes[extension] : undefined;
  return type?.signature(bytes) ? type : null;
};

export class InvalidImageError extends Error {
  constructor() {
    super("Only valid JPEG, PNG, GIF, and WebP images are supported.");
    this.name = "InvalidImageError";
  }
}

export class ImageProcessingBusyError extends Error {
  constructor() {
    super("Image processing is busy. Please retry shortly.");
    this.name = "ImageProcessingBusyError";
  }
}

const variantPaths = (filepath: string) =>
  VARIANT_WIDTHS.map((width) => join(dirname(filepath), variantName(basename(filepath), width)));

/**
 * Writes the WebP variants of a verified, normalized, width-tagged upload (`media-x-1200w.jpg`): one per variant
 * width below the tagged width, so every srcset descriptor is the file's real width. Returns the paths written.
 * A decode failure is an InvalidImageError; file system errors propagate. On error, removes what it wrote.
 */
export const writeImageVariants = async (filepath: string): Promise<string[]> => {
  const width = sourceWidth(basename(filepath));
  if (!width) return [];
  const written: string[] = [];
  try {
    for (const variantWidth of variantWidthsFor(width)) {
      let variant: Buffer;
      try {
        variant = await sharp(filepath, { limitInputPixels: 20_000_000, failOn: "error" })
          .resize({ width: variantWidth })
          .webp({ quality: 80 })
          .toBuffer();
      } catch {
        throw new InvalidImageError();
      }
      const target = join(dirname(filepath), variantName(basename(filepath), variantWidth));
      await writeFile(target, variant, { flag: "wx" });
      written.push(target);
    }
  } catch (error) {
    await Promise.all(written.map((path) => unlink(path).catch(() => undefined)));
    throw error;
  }
  return written;
};

export const verifyUploadedImages = async (
  files: File | File[] | undefined,
  options: { variants?: boolean } = {},
): Promise<VerifiedUpload> => {
  const list = files ? (Array.isArray(files) ? files : [files]) : [];
  if (!list.length) throw new InvalidImageError();

  try {
    for (const file of list) {
      const handle = await open(file.filepath, "r");
      const header = Buffer.alloc(4096);
      try {
        const { bytesRead } = await handle.read(header, 0, header.length, 0);
        if (!detectSupportedImageType(file.filepath, header.subarray(0, bytesRead))) throw new InvalidImageError();
      } finally {
        await handle.close();
      }

      if (activeImageNormalizations >= MAX_CONCURRENT_IMAGE_NORMALIZATIONS) throw new ImageProcessingBusyError();
      activeImageNormalizations += 1;
      try {
        let metadata: Metadata;
        try {
          metadata = await sharp(file.filepath, { limitInputPixels: 20_000_000, failOn: "error" }).metadata();
        } catch {
          throw new InvalidImageError();
        }
        const extension = file.filepath.split(".").pop()?.toLowerCase();
        const formats: Record<string, "jpeg" | "png" | "gif" | "webp"> = {
          jpg: "jpeg", jpeg: "jpeg", png: "png", gif: "gif", webp: "webp",
        };
        const format = extension ? formats[extension] : undefined;
        if (!format || metadata.format !== format || !metadata.width || !metadata.height || metadata.width * metadata.height > 20_000_000) {
          throw new InvalidImageError();
        }

        let normalized: Buffer;
        let normalizedWidth: number;
        try {
          const result = await sharp(file.filepath, { limitInputPixels: 20_000_000, failOn: "error" })
          .rotate()
          .resize({ width: 5000, height: 5000, fit: "inside", withoutEnlargement: true })
          .toFormat(format)
          .toBuffer({ resolveWithObject: true });
          normalized = result.data;
          normalizedWidth = result.info.width;
        } catch {
          throw new InvalidImageError();
        }
        if (normalized.length > 10 * 1024 * 1024 || !detectSupportedImageType(file.filepath, normalized)) {
          throw new InvalidImageError();
        }
        const normalizedPath = `${file.filepath}.normalized`;
        await writeFile(normalizedPath, normalized, { flag: "wx" });
        // Variants: the stored name carries the true width (see image-variants.ts). Animated images and GIFs get none.
        const animated = (metadata.pages ?? 1) > 1;
        const target = options.variants && format !== "gif" && !animated
          ? join(dirname(file.filepath), widthTaggedName(basename(file.filepath), normalizedWidth))
          : file.filepath;
        if (target === file.filepath) {
          await rename(normalizedPath, target);
        } else {
          // Remove the raw upload before the rename: a failure at any step then leaves only paths the cleanup below
          // knows (the raw name and its `.normalized` until the rename, the tagged name and its variants after it).
          await unlink(file.filepath);
          await rename(normalizedPath, target);
          file.filepath = target;
          await writeImageVariants(file.filepath);
        }
      } finally {
        activeImageNormalizations -= 1;
      }
    }
  } catch (error) {
    await Promise.all(list.flatMap((file) => [
      unlink(file.filepath).catch(() => undefined),
      unlink(`${file.filepath}.normalized`).catch(() => undefined),
      ...variantPaths(file.filepath).map((path) => unlink(path).catch(() => undefined)),
    ]));
    throw error;
  }
  return { files: list };
};

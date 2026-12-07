import { lstat, open, realpath } from "fs/promises";
import type { Readable } from "stream";
import { resolve, sep } from "path";
import { detectSupportedImageType } from "@/lib/uploaded-image";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const uploadRoot = () => resolve(process.env.ROOT_DIR || process.cwd(), "uploads");

const resolveImagePaths = (imageName: string, directory: string) => {
  if (!imageName || imageName !== imageName.split(/[\\/]/).pop() || imageName === "." || imageName === "..") {
    throw new Error("Invalid image path");
  }
  const root = uploadRoot();
  const imageRoot = resolve(root, directory.replace(/^[/\\]+/, ""));
  const target = resolve(imageRoot, imageName);
  if ((imageRoot !== root && !imageRoot.startsWith(`${root}${sep}`)) ||
      (target !== imageRoot && !target.startsWith(`${imageRoot}${sep}`))) {
    throw new Error("Invalid image path");
  }
  return { imageRoot, target };
};

const resolveExistingImagePath = async (imageName: string, directory: string) => {
  const { imageRoot, target } = resolveImagePaths(imageName, directory);
  const [canonicalRoot, canonicalTarget, metadata] = await Promise.all([
    realpath(imageRoot), realpath(target), lstat(target),
  ]);
  if (metadata.isSymbolicLink() || !metadata.isFile() || !canonicalTarget.startsWith(`${canonicalRoot}${sep}`)) {
    throw new Error("Invalid image path");
  }
  return { canonicalTarget, size: metadata.size };
};

// This path builder is for trusted server-side writes, such as Puppeteer screenshots.
export const getImagePath = (imageName: string, directory: string): string => {
  return resolveImagePaths(imageName, directory).target;
};

export interface PublicImage {
  bytes: Buffer;
  mime: string;
}

export const readPublicImage = async (imageName: string, directory: string): Promise<PublicImage | null> => {
  try {
    const { canonicalTarget, size } = await resolveExistingImagePath(imageName, directory);
    if (size > MAX_IMAGE_BYTES) return null;
    // Re-check the size on the opened handle (the file can be replaced by rename after the lstat).
    const handle = await open(canonicalTarget, "r");
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.size > MAX_IMAGE_BYTES) return null;
      const bytes = await handle.readFile();
      const type = detectSupportedImageType(imageName, bytes);
      return type ? { bytes, mime: type.mime } : null;
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
};

export const openPublicImage = async (
  imageName: string,
  directory: string,
): Promise<{ stream: Readable; size: number; mime: string } | null> => {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const { canonicalTarget, size } = await resolveExistingImagePath(imageName, directory);
    if (size > MAX_IMAGE_BYTES) return null;
    handle = await open(canonicalTarget, "r");
    // Size and type come from the opened handle, not the earlier lstat: a preview can be replaced by rename in between.
    const opened = await handle.stat();
    if (!opened.isFile() || opened.size === 0 || opened.size > MAX_IMAGE_BYTES) {
      await handle.close();
      return null;
    }
    const head = Buffer.alloc(Math.min(4096, opened.size));
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    const type = detectSupportedImageType(imageName, head.subarray(0, bytesRead));
    if (!type) {
      await handle.close();
      return null;
    }
    // Bounded to the stat'ed size so Content-Length always matches the bytes sent.
    const stream = handle.createReadStream({ start: 0, end: opened.size - 1 });
    return { stream, size: opened.size, mime: type.mime };
  } catch {
    await handle?.close().catch(() => {});
    return null;
  }
};

import type { NextApiRequest, NextApiResponse } from "next";
import { pipeline } from "stream/promises";
import { openPublicImage } from "@/lib/image-files";

export const SAFE_NAME = /^[A-Za-z0-9._-]{1,200}$/;

/**
 * Streams a public image from `directory`. `pipeline` destroys the file stream (closing its handle) when the
 * client disconnects or either side errors, and the handler awaits it so the request lifecycle is complete.
 */
export const servePublicImage = async (
  req: NextApiRequest,
  res: NextApiResponse,
  directory: string,
  cacheControl: string,
) => {
  const head = req.method === "HEAD";
  if (req.method !== "GET" && !head) {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).end();
  }
  const imageName = Array.isArray(req.query.slug) ? req.query.slug.join("/") : req.query.slug || "";
  if (!SAFE_NAME.test(imageName)) return res.status(404).end();
  const image = await openPublicImage(imageName, directory);
  if (!image) return res.status(404).end();
  res.setHeader("Content-Type", image.mime);
  res.setHeader("Content-Length", String(image.size));
  res.setHeader("Cache-Control", cacheControl);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  res.status(200);
  if (head) {
    image.stream.destroy();
    return res.end();
  }
  try {
    await pipeline(image.stream, res);
  } catch {
    image.stream.destroy();
    res.destroy();
  }
};

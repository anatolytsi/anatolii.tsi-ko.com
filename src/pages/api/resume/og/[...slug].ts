import type { NextApiRequest, NextApiResponse } from "next";
import { createRoute } from "@/lib/api/route";
import { ogJpeg } from "@/lib/og-image";

const serve = async (req: NextApiRequest, res: NextApiResponse) => {
  const name = Array.isArray(req.query.slug) ? req.query.slug.join("/") : req.query.slug || "";
  const jpeg = await ogJpeg(name);
  if (!jpeg) return res.status(404).end();
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Content-Length", String(jpeg.bytes.length));
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
  res.status(200);
  return req.method === "HEAD" ? res.end() : res.end(jpeg.bytes);
};

export default createRoute("resume-og", { GET: serve, HEAD: serve });

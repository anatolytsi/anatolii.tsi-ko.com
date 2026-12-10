import type { NextApiRequest, NextApiResponse } from "next";
import { IMAGES_URL } from ".";
import { servePublicImage } from "@/lib/serve-image";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  return servePublicImage(req, res, IMAGES_URL, "public, max-age=31536000, immutable");
}

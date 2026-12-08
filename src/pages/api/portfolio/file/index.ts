import { NextApiRequest, NextApiResponse } from "next";
import { parseForm, FormidableError, convertToRelativePath, ROOT_UPLOAD_DIR, convertToAbsolutePath } from "@/lib/parse-form";
import { readdir } from "fs/promises";
import { onContentChanged } from "@/lib/content-version";
import { auditLog } from "@/lib/audit-log";
import { getClientIp } from "@/lib/client-ip";
import { hasTrustedOrigin, isAdminRequest } from "@/lib/admin-auth";
import { allowRequestWithinLimit } from "@/lib/request-rate-limit";
import { parseVariantName } from "@/lib/image-variants";
import { ImageProcessingBusyError, InvalidImageError, MediaApiResponse, verifyUploadedImages } from "@/lib/uploaded-image";

export const IMAGES_URL = '/image/portfolio';
export const IMAGES_PATH = `${ROOT_UPLOAD_DIR}${IMAGES_URL}`;

export const API_URL = '/api/portfolio/file'

const IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const SAFE_NAME = /^[A-Za-z0-9._-]{1,200}$/;
const hasAllowedExtension = (file: string) => IMAGE_TYPES.includes((file.split('.').pop() || '').toLowerCase());

const convertToApiPath = (filePath: string) => {
  return `${API_URL}${convertToRelativePath(filePath).replace(IMAGES_URL, '')}`;
}

export const getFiles = async (dirpath: string) => {
  try {
    let files = (await readdir(convertToAbsolutePath(dirpath))).filter((file) => SAFE_NAME.test(file) && file.includes('.') && hasAllowedExtension(file) && !parseVariantName(file));
    files = await Promise.all(files.map((async (file) => {
      return convertToApiPath(`/${file}`);
    })))
    return files;
  } catch (e) {
    console.error(e);
    return [];
  }
}

export const getImages = async (dirpath: string) => {
  let files = await getFiles(dirpath);
  let images = await Promise.all(files.filter(((file) => {
    let splitStr = file.split('.');
    if (splitStr.length) {
      let extension = splitStr[splitStr.length - 1].toLowerCase();
      return IMAGE_TYPES.includes(extension);
    }
    return false;
  })))
  return images;
}

const handler = async (
    req: NextApiRequest,
    res: NextApiResponse<MediaApiResponse>
  ) => {
    if (req.method === "GET") {
      if (!(await isAdminRequest(req, res))) {
        res.status(403).json({ data: null, error: "Forbidden" });
        return;
      }
      let images = await getFiles(IMAGES_URL);
      res.status(200).send({data: {urls: images}, error: null});
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      res.status(405).json({
        data: null,
        error: "Method Not Allowed",
      });
      return;
    }
    if (!(await isAdminRequest(req, res)) || !hasTrustedOrigin(req)) {
      res.status(403).json({ data: null, error: "Forbidden" });
      return;
    }
    if (!allowRequestWithinLimit(req, 'admin-upload-minute', 8, 60_000) ||
        !allowRequestWithinLimit(req, 'admin-upload-hour', 50, 60 * 60_000)) {
      res.status(429).json({ data: null, error: 'Too many uploads; try again later' });
      return;
    }
    try {
      const { files } = await parseForm(req, IMAGES_PATH);
      const media = await verifyUploadedImages(files.media, { variants: true });
      const urls = media.files.map((file) => convertToApiPath(file.filepath));
      onContentChanged();
      auditLog('upload', { ip: getClientIp(req), route: 'portfolio', files: urls.length });
  
      res.status(200).json({
        data: {
          urls,
        },
        error: null,
      });
    } catch (e) {
      if (e instanceof FormidableError || e instanceof InvalidImageError || e instanceof ImageProcessingBusyError) {
        const statusCode = e instanceof FormidableError ? e.httpCode || 400 : e instanceof ImageProcessingBusyError ? 429 : 400;
        res.status(statusCode).json({ data: null, error: e.message });
      } else {
        console.error(e);
        res.status(500).json({ data: null, error: "Internal Server Error" });
      }
    }
  };
  
  export const config = {
    api: {
      bodyParser: false,
    },
  };
  
  export default handler;

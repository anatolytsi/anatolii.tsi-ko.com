import { NextApiRequest, NextApiResponse } from "next";
import { parseForm, FormidableError, convertToRelativePath, ROOT_UPLOAD_DIR } from "@/lib/parse-form";
import { onContentChanged } from "@/lib/content-version";
import { auditLog } from "@/lib/audit-log";
import { getClientIp } from "@/lib/client-ip";
import { hasTrustedOrigin, isAdminRequest } from "@/lib/admin-auth";
import { allowRequestWithinLimit } from "@/lib/request-rate-limit";
import { ImageProcessingBusyError, InvalidImageError, MediaApiResponse, verifyUploadedImages } from "@/lib/uploaded-image";

export const IMAGES_URL = '/image/resume';
export const IMAGES_PATH = `${ROOT_UPLOAD_DIR}${IMAGES_URL}`;

export const API_URL = '/api/resume/file'

const convertToApiPath = (filePath: string) => {
  return `${API_URL}${convertToRelativePath(filePath).replace(IMAGES_URL, '')}`;
}

const handler = async (
    req: NextApiRequest,
    res: NextApiResponse<MediaApiResponse>
  ) => {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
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
      auditLog('upload', { ip: getClientIp(req), route: 'resume', files: urls.length });
  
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

import type { NextApiRequest } from "next";
import { randomUUID } from "crypto";
import { join } from "path";
import { Transform } from "stream";
import type { IncomingMessage } from "http";
import formidable, { errors as formidableErrors } from "formidable";
import { mkdir, stat } from "fs/promises";

// formidable 3 exports the class as `errors.default` at runtime; its typings call it `errors.FormidableError`.
type FormidableErrorClass = typeof formidableErrors.FormidableError;
export const FormidableError: FormidableErrorClass =
  (formidableErrors as unknown as { default?: FormidableErrorClass }).default ?? formidableErrors.FormidableError;

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };

export const ROOT_UPLOAD_DIR = '/uploads';
const MAX_UPLOAD_REQUEST_SIZE = 12 * 1024 * 1024;

export const convertToRelativePath = (filePath: string) => {
  return filePath.replace(process.env.ROOT_DIR || process.cwd(), '').replaceAll('\\', '/').replace(ROOT_UPLOAD_DIR, '');
}

export const convertToAbsolutePath = (filePath: string) => {
  return `${process.env.ROOT_DIR || process.cwd()}${ROOT_UPLOAD_DIR}${filePath}`;
}

export const parseForm = async (
  req: NextApiRequest, uploadPath: string
): Promise<{ fields: formidable.Fields; files: formidable.Files }> => {
  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_UPLOAD_REQUEST_SIZE) {
    throw new FormidableError('Upload request exceeds the 12 MB limit.', 0, 413);
  }
  const uploadDir = join(
    process.env.ROOT_DIR || process.cwd(),
    uploadPath
  );

  // Prepare the directory before the Promise: an error thrown inside an async executor would leave the
  // promise pending forever and the upload request hanging.
  try {
    await stat(uploadDir);
  } catch (e: any) {
    if (e.code !== "ENOENT") throw e;
    await mkdir(uploadDir, { recursive: true, mode: 0o750 });
  }

  return await new Promise((resolve, reject) => {
    const form = formidable({
      maxFiles: 10,
      maxFileSize: 1024 * 1024 * 10, // 10mb
      maxFields: 5,
      maxFieldsSize: 1024,
      uploadDir,
      filename: (_name, _ext, part) => `media-${randomUUID()}.${EXTENSIONS[part.mimetype || ""] || "bin"}`,
      filter: (part) => {
        return (
          part.name === "media" && ["image/jpeg", "image/png", "image/gif", "image/webp"].includes(part.mimetype || "")
        );
      },
    });

    let bytesReceived = 0;
    let requestLimitExceeded = false;
    const limitedRequest = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytesReceived += chunk.length;
        if (bytesReceived > MAX_UPLOAD_REQUEST_SIZE) {
          requestLimitExceeded = true;
          callback(new FormidableError('Upload request exceeds the 12 MB limit.', 0, 413));
          return;
        }
        callback(null, chunk);
      },
    }) as Transform & { headers: NextApiRequest['headers'] };
    limitedRequest.headers = req.headers;
    limitedRequest.once('error', () => {
      if (requestLimitExceeded) {
        // Stop feeding bytes to the multipart parser, then drain the request without buffering it.
        req.unpipe(limitedRequest);
        req.resume();
      }
    });
    req.once('error', (error) => limitedRequest.destroy(error));
    req.once('aborted', () => {
      limitedRequest.destroy(new FormidableError('Request aborted.', 0, 400));
    });

    form.parse(limitedRequest as unknown as IncomingMessage, function (err, fields, files) {
      if (err) {
        reject(err);
      } else {
        resolve({ fields, files });
      }
    });
    req.pipe(limitedRequest);
  });
};

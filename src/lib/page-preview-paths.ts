import { convertToRelativePath } from "@/lib/parse-form";

export const PAGE_PREVIEW_IMAGES_URL = "/image/pagePreviews";
export const PAGE_PREVIEW_API_URL = "/api/pagePreviews";

export const convertPagePreviewPathToApiUrl = (filePath: string) => {
  return `${PAGE_PREVIEW_API_URL}${convertToRelativePath(filePath).replace(PAGE_PREVIEW_IMAGES_URL, "")}`;
};

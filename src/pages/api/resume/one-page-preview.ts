import { isAdminRequest } from '@/lib/admin-auth';
import { createRoute } from '@/lib/api/route';
import { ExportBusyError, getExport } from '@/lib/export-service';
import { renderOnePagePreview } from '@/lib/page-exports';

/** The admin's picture of the one-page PDF (src/components/admin/OnePagePreview.tsx), rendered in the PDF queue. */
export default createRoute('resume/one-page-preview', {
  GET: async (req, res) => {
    if (!(await isAdminRequest(req, res))) return res.status(403).json({ error: 'Forbidden' });
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const preview = await getExport('resume:single:preview:owner', renderOnePagePreview);
      return res.status(200).json(JSON.parse(String(preview)));
    } catch (error) {
      if (!(error instanceof ExportBusyError)) throw error;
      res.setHeader('Retry-After', '30');
      return res.status(503).json({ error: 'Busy' });
    }
  },
});

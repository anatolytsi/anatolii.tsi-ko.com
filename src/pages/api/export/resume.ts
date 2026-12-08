import { createRoute } from '@/lib/api/route';
import { sendResumePdf } from '@/lib/resume-pdf';

// Public URLs: /resume.pdf and /resume-single-page.pdf (rewrites in next.config.js).
export default createRoute('export/resume', {
  GET: (req, res) => sendResumePdf(req, res, req.query.singlePage === 'true'),
});

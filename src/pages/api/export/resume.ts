import type { NextApiRequest, NextApiResponse } from 'next';
import { createRoute } from '@/lib/api/route';
import { sendResumePdf } from '@/lib/resume-pdf';

// Public URLs: /resume.pdf and /resume-single-page.pdf (rewrites in next.config.js).
const send = (req: NextApiRequest, res: NextApiResponse) => sendResumePdf(req, res, req.query.singlePage === 'true');

// HEAD is answered like GET (Node sends no body), as the page did before: `curl -I` and link checkers use it.
export default createRoute('export/resume', { GET: send, HEAD: send });

// PDFs can exceed Next's 4 MB response warning threshold (portfolio images are inlined).
export const config = { api: { responseLimit: false } };

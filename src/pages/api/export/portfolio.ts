import { createRoute } from '@/lib/api/route';
import { sendPortfolioPdf } from '@/lib/resume-pdf';

// Public URL: /portfolio.pdf (rewrite in next.config.js).
// HEAD is answered like GET (Node sends no body), as the page did before.
export default createRoute('export/portfolio', { GET: sendPortfolioPdf, HEAD: sendPortfolioPdf });

// PDFs can exceed Next's 4 MB response warning threshold (portfolio images are inlined).
export const config = { api: { responseLimit: false } };

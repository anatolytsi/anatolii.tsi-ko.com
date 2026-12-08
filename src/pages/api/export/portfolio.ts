import { createRoute } from '@/lib/api/route';
import { sendPortfolioPdf } from '@/lib/resume-pdf';

// Public URL: /portfolio.pdf (rewrite in next.config.js).
export default createRoute('export/portfolio', { GET: sendPortfolioPdf });

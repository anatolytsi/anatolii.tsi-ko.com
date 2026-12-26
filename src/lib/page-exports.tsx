import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CvSheet } from '@/components/cv/CvSheet';
import type { IResumeProps } from '@/lib/cv-types';
import { PortfolioSheet } from '@/components/portfolio/PortfolioSheet';
import { getContentGeneration } from '@/lib/content-version';
import { getDb } from '@/lib/mongodb';
import { fitNotes, fitSteps } from '@/lib/cv-fit';
import { fitOnePage, recordOnePageFit } from '@/lib/pdf-fit';
import { loadPortfolioData } from '@/lib/portfolio-data';
import { printCss, printDocument, type PrintPage } from '@/lib/print-document';
import { inlineImages, printPdf, printSession } from '@/lib/puppeteerHelper';
import { loadResumeData } from '@/lib/resume-data';
import { API_URL as RESUME_API_URL, IMAGES_URL as RESUME_IMAGES_URL } from '@/pages/api/resume/file';
import { API_URL as PORTFOLIO_API_URL, IMAGES_URL as PORTFOLIO_IMAGES_URL } from '@/pages/api/portfolio/file';

// Server-only render helpers. They live outside the page modules so Next does not bundle them (and mongodb) for the client.

/** A sheet's markup in a self-contained print document (reviews/ui-design.md §5-6). */
const document = (page: PrintPage, title: string, sheet: React.ReactElement, images: [string, string]) =>
  inlineImages(printDocument({ title, markup: renderToStaticMarkup(sheet), css: printCss(page) }), ...images);

const print = async (page: PrintPage, title: string, sheet: React.ReactElement, images: [string, string]) =>
  printPdf(await document(page, title, sheet, images));

const OWNER = 'Anatolii Tsirkunenko'; // as in the pages' <title> fallbacks
const ownerName = (data: IResumeProps) => data.personalInfo?.fullName?.trim() || OWNER;

/**
 * The one-page CV must fit one page. If it does not, the ladder in src/lib/cv-fit.ts is taken as far as needed
 * (fitOnePage). If even all of it does not fit, the PDF ships as it is and the admin's CV view warns.
 * All attempts share one Chromium and one render timeout, so the export slot is held for a bounded time.
 */
const renderOnePage = async (data: IResumeProps, now: number, forOwner: boolean, generation: number): Promise<Buffer> => {
  const steps = fitSteps(data, now);
  const result = await printSession(async (printHtml) => {
    const render = async (step: number, keepCertificates = false) => ({
      ...await printHtml(await document('/resume', `${ownerName(data)} · CV`,
        <CvSheet data={data} now={now} variant="onePage" print step={step} keepCertificates={keepCertificates} />,
        [RESUME_API_URL, RESUME_IMAGES_URL])),
      step, keepCertificates,
    });
    const fitted = await fitOnePage((step) => render(step), steps.length);
    // The certificates have a column of their own: when the other column was the full one, they can stay listed.
    if (fitted.pages > 1 || fitted.step < 2 || steps[0].kind !== 'certificates') return fitted;
    const listed = await render(fitted.step, true);
    return listed.pages <= 1 ? listed : fitted;
  });
  recordOnePageFit(forOwner ? 'resume:single:owner' : 'resume:single', result.pages, generation, 
    fitNotes(steps, result.step, result.keepCertificates), result.step);
  return result.pdf;
};

/** `forOwner` adds the admin's private contact details to the public content. Serve that result only to the admin. */
export const renderResumePdf = async (singlePage: boolean, forOwner = false): Promise<Buffer> => {
  const generation = getContentGeneration(); // before the load, as the export cache reads it: an edit meanwhile marks this stale
  const data = await loadResumeData(await getDb(), { audience: 'public', revealContact: forOwner });
  const now = Date.now();
  if (singlePage) return renderOnePage(data, now, forOwner, generation);
  const { pdf } = await print('/resume', `${ownerName(data)} · CV`, <CvSheet data={data} now={now} print />,
    [RESUME_API_URL, RESUME_IMAGES_URL]);
  return pdf;
};

export const renderPortfolioPdf = async (): Promise<Buffer> => {
  const props = await loadPortfolioData(await getDb(), { audience: 'public' });
  const { pdf } = await print('/portfolio', `${OWNER} · Portfolio`,
    <PortfolioSheet items={props.portfolioExps} now={Date.now()} byline={OWNER} />, [PORTFOLIO_API_URL, PORTFOLIO_IMAGES_URL]);
  return pdf;
};

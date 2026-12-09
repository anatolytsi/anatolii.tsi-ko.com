import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CvSheet } from '@/components/cv/CvSheet';
import type { IResumeProps } from '@/components/resume/common';
import { PortfolioSheet } from '@/components/portfolio/PortfolioSheet';
import { getContentGeneration } from '@/lib/content-version';
import { getDb } from '@/lib/mongodb';
import { createPagePreview } from '@/lib/pagePreviewCreator';
import { fitOnePage, recordOnePageFit } from '@/lib/pdf-fit';
import { loadPortfolioData } from '@/lib/portfolio-data';
import { printCss, printDocument, type PrintPage } from '@/lib/print-document';
import { inlineImages, printPdf, printSession } from '@/lib/puppeteerHelper';
import { loadResumeData } from '@/lib/resume-data';
import { API_URL as RESUME_API_URL, IMAGES_URL as RESUME_IMAGES_URL } from '@/pages/api/resume/file';
import { API_URL as PORTFOLIO_API_URL, IMAGES_URL as PORTFOLIO_IMAGES_URL } from '@/pages/api/portfolio/file';
import PDFLayout from '@/components/resume/PdfLayout';
import Resume from '@/pages/resume';
import Portfolio from '@/pages/portfolio';

// Server-only render helpers. They live outside the page modules so Next does not bundle them (and mongodb) for the client.

/** A sheet's markup in a self-contained print document (reviews/ui-design.md §5-6). */
const document = (page: PrintPage, title: string, sheet: React.ReactElement, images: [string, string]) =>
  inlineImages(printDocument({ title, markup: renderToStaticMarkup(sheet), css: printCss(page) }), ...images);

const print = async (page: PrintPage, title: string, sheet: React.ReactElement, images: [string, string]) =>
  printPdf(await document(page, title, sheet, images));

const OWNER = 'Anatolii Tsirkunenko'; // as in the pages' <title> fallbacks
const ownerName = (data: IResumeProps) => data.personalInfo?.fullName?.trim() || OWNER;

/**
 * The one-page CV must fit one page. If it does not, the oldest entries keep one bullet each, as few of them as
 * needed (fitOnePage). If even all of them trimmed do not fit, the PDF ships as it is and the admin's CV view warns.
 * All attempts share one Chromium and one render timeout, so the export slot is held for a bounded time.
 */
const renderOnePage = async (data: IResumeProps, now: number, forOwner: boolean): Promise<Buffer> => {
  const generation = getContentGeneration();
  const entries = [data.jobExperience, data.internships, data.projects].reduce((n, list) => n + (list?.length ?? 0), 0);
  const result = await printSession(async (printHtml) => fitOnePage(async (trim) => printHtml(await document('/',
    `${ownerName(data)} · CV`, <CvSheet data={data} now={now} variant="onePage" print trim={trim} />,
    [RESUME_API_URL, RESUME_IMAGES_URL])), entries));
  recordOnePageFit(forOwner ? 'resume:single:owner' : 'resume:single', result.pages, generation);
  return result.pdf;
};

/** `forOwner` adds the admin's private contact details to the public content. Serve that result only to the admin. */
export const renderResumePdf = async (singlePage: boolean, forOwner = false): Promise<Buffer> => {
  const data = await loadResumeData(await getDb(), { audience: 'public', revealContact: forOwner });
  const now = Date.now();
  if (singlePage) return renderOnePage(data, now, forOwner);
  const { pdf } = await print('/resume', `${ownerName(data)} · CV`, <CvSheet data={data} now={now} />,
    [RESUME_API_URL, RESUME_IMAGES_URL]);
  return pdf;
};

export const renderPortfolioPdf = async (): Promise<Buffer> => {
  const props = await loadPortfolioData(await getDb(), { audience: 'public' });
  const { pdf } = await print('/portfolio', `${OWNER} · Portfolio`,
    <PortfolioSheet items={props.portfolioExps} now={Date.now()} byline={OWNER} />, [PORTFOLIO_API_URL, PORTFOLIO_IMAGES_URL]);
  return pdf;
};

// The link previews (og:image) still render the legacy layout; they move to the print document in a later step.
const resumeElement = async () => {
  const props = await loadResumeData(await getDb(), { audience: 'public' });
  props.forExport = true;
  props.isAdmin = false;
  return <PDFLayout><Resume {...props} /></PDFLayout>;
};

const portfolioElement = async () => {
  const props = await loadPortfolioData(await getDb(), { audience: 'public' });
  props.forExport = true;
  props.isAdmin = false;
  return <PDFLayout><Portfolio {...props} /></PDFLayout>;
};

export const renderResumePreview = async (): Promise<string> =>
  createPagePreview(await resumeElement(), RESUME_API_URL, RESUME_IMAGES_URL, 'Resume');

export const renderPortfolioPreview = async (): Promise<string> =>
  createPagePreview(await portfolioElement(), PORTFOLIO_API_URL, PORTFOLIO_IMAGES_URL, 'Portfolio');

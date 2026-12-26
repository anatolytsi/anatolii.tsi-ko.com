import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';

import { CvSheet } from '@/components/cv/CvSheet';
import type { IResumeProps } from '@/lib/cv-types';
import { PortfolioSheet } from '@/components/portfolio/PortfolioSheet';
import { getContentGeneration } from '@/lib/content-version';
import { getDb } from '@/lib/mongodb';
import { recordOnePageFit } from '@/lib/pdf-fit';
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

const onePageDocument = (data: IResumeProps, now: number) =>
  document('/resume', `${ownerName(data)} · CV`, <CvSheet data={data} now={now} variant="onePage" print />, [RESUME_API_URL, RESUME_IMAGES_URL]);

/** The one-page CV prints what the owner left in it. If that takes more than one page, the admin's CV view says so. */
const renderOnePage = async (data: IResumeProps, now: number, forOwner: boolean, generation: number): Promise<Buffer> => {
  const { pdf, pages } = await printPdf(await onePageDocument(data, now));
  recordOnePageFit(forOwner ? 'resume:single:owner' : 'resume:single', pages, generation);
  return pdf;
};

// The one-page sheet on A4 (Cv.module.scss, `@page onep`): on a screen the page margins become padding.
const MM = 96 / 25.4;
const PREVIEW_STYLE = '<style>html,body{margin:0}body{box-sizing:border-box;width:210mm;min-height:297mm;padding:10mm 12mm 9mm 13mm}</style>';
const PAGE_END_MM = 297 - 9;

/** The one-page CV as visitors get it, as a picture for the admin: `pageEnd` is where page 1 ends, as a share of its height. */
export type OnePagePreview = { pages: number; image: string; pageEnd: number };

export const renderOnePagePreview = async (): Promise<string> => {
  const generation = getContentGeneration();
  const data = await loadResumeData(await getDb(), { audience: 'public', onePageChoices: true });
  const html = await onePageDocument(data, Date.now());
  const { pages, png } = await printSession(async (print, shoot) => ({
    pages: (await print(html)).pages, // the PDF itself decides whether it fits
    png: await shoot(html.replace('</head>', `${PREVIEW_STYLE}</head>`), Math.round(210 * MM)),
  }));
  recordOnePageFit('resume:single', pages, generation);
  const { data: webp, info } = await sharp(png).webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
  const preview: OnePagePreview = {
    pages, image: `data:image/webp;base64,${webp.toString('base64')}`, pageEnd: Math.min(1, (PAGE_END_MM * MM * 1.5) / info.height),
  };
  return JSON.stringify(preview);
};

/** `forOwner` adds the admin's private contact details to the public content. Serve that result only to the admin. */
export const renderResumePdf = async (singlePage: boolean, forOwner = false): Promise<Buffer> => {
  const generation = getContentGeneration(); // before the load, as the export cache reads it: an edit meanwhile marks this stale
  const data = await loadResumeData(await getDb(), { audience: 'public', revealContact: forOwner, onePageChoices: singlePage });
  const now = Date.now();
  if (singlePage) return renderOnePage(data, now, forOwner, generation);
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

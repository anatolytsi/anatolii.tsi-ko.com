import React from 'react';
import { getDb } from '@/lib/mongodb';
import PDFLayout from '@/components/resume/PdfLayout';
import pdfHelper from '@/lib/pdfHelper';
import { createPagePreview } from '@/lib/pagePreviewCreator';
import { loadResumeData } from '@/lib/resume-data';
import { loadPortfolioData } from '@/lib/portfolio-data';
import { API_URL as RESUME_API_URL, IMAGES_URL as RESUME_IMAGES_URL } from '@/pages/api/resume/file';
import { API_URL as PORTFOLIO_API_URL, IMAGES_URL as PORTFOLIO_IMAGES_URL } from '@/pages/api/portfolio/file';
import Resume from '@/pages/resume';
import Portfolio from '@/pages/portfolio';

// Server-only render helpers. They live outside the page modules so Next does not bundle them (and mongodb) for the client.

const resumeElement = async (shortVersion: boolean, revealContact = false) => {
  const props = await loadResumeData(await getDb(), { audience: 'public', shortVersion, revealContact });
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

/** `forOwner` adds the admin's private contact details to the public content. Serve that result only to the admin. */
export const renderResumePdf = async (singlePage: boolean, forOwner = false): Promise<Buffer> =>
  pdfHelper.componentToPDFBuffer(await resumeElement(singlePage, forOwner), RESUME_API_URL, RESUME_IMAGES_URL, 'Resume', singlePage);

export const renderResumePreview = async (): Promise<string> =>
  createPagePreview(await resumeElement(false), RESUME_API_URL, RESUME_IMAGES_URL, 'Resume');

export const renderPortfolioPdf = async (): Promise<Buffer> =>
  pdfHelper.componentToPDFBuffer(await portfolioElement(), PORTFOLIO_API_URL, PORTFOLIO_IMAGES_URL, 'Portfolio');

export const renderPortfolioPreview = async (): Promise<string> =>
  createPagePreview(await portfolioElement(), PORTFOLIO_API_URL, PORTFOLIO_IMAGES_URL, 'Portfolio');

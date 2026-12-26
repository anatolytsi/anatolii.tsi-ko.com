import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import { IPortfolioExperience } from '@/lib/cv-types';
import { sanitizePersistedRecords } from '@/lib/record-validation';
import type { Audience } from '@/lib/resume-data';
import { getContentGeneration } from '@/lib/content-version';
import { processState } from '@/lib/process-state';
import { publicProjects } from '@/lib/public-projects';

/** The CV collection a portfolio entry's experience comes from. */
export type PortfolioKind = 'job' | 'education' | 'internship' | 'project';

const LIMIT = 500;
const MAX_TIME_MS = 5000;

export interface IPortfolioData {
  isAdmin: boolean;
  portfolioExps: IPortfolioExperience[];
}

export const loadPortfolioData = async (db: Db, { audience }: { audience: Audience }): Promise<IPortfolioData> => {
  const isPublic = audience === 'public';
  const filterCurrent: any = { endDate: 0 };
  const filterPast: any = { endDate: { $gt: 0 } };
  const sortCurrent: any = { startDate: -1 };
  const sortPast: any = { endDate: -1 };

  if (isPublic) {
    filterCurrent.startDate = { $lt: new Date().getTime() };
    filterCurrent.isVisible = true;
    filterPast.startDate = { $lt: new Date().getTime() };
    filterPast.isVisible = true;
  }

  const readBoth = async (name: string) => {
    const collection = db.collection(name);
    const find = (filter: any, sort: any) =>
      collection.find(filter).sort(sort).limit(LIMIT).maxTimeMS(MAX_TIME_MS).toArray();
    const [current, past] = await Promise.all([find(filterCurrent, sortCurrent), find(filterPast, sortPast)]);
    return [
      ...sanitizePersistedRecords(name as any, current),
      ...sanitizePersistedRecords(name as any, past),
    ];
  };

  const [jobExperiences, education, internships, projects] = await Promise.all([
    readBoth('jobExperience'),
    readBoth('education'),
    readBoth('internships'),
    readBoth('projects'),
  ]);

  if (isPublic) {
    // Stored but shown by no public page.
    for (const record of [...jobExperiences, ...education, ...internships, ...projects] as any[]) {
      delete record.credentialId;
      delete record.issuerLink;
      delete record.onePage;
    }
  }

  const tag = (kind: PortfolioKind) => (items: any[]) => items.map((experience) => ({ kind, experience }));
  const tagged = [
    ...tag('job')(jobExperiences), ...tag('education')(education),
    ...tag('internship')(internships), ...tag('project')(projects),
  ];
  const experiences = tagged.map(({ experience }) => experience);
  const experienceIds = experiences.flatMap(({ _id }) => {
    const stringId = String(_id);
    try {
      return [stringId, new ObjectId(stringId)];
    } catch {
      return [stringId];
    }
  });
  const existingPortfolios = experienceIds.length
    ? await db.collection('expPortfolios').find({ experience: { $in: experienceIds } }).limit(LIMIT).maxTimeMS(MAX_TIME_MS).toArray()
    : [];
  const safePortfolios = sanitizePersistedRecords('expPortfolios', existingPortfolios);
  const portfoliosByExperience = new Map(safePortfolios.map((portfolio) => [String(portfolio.experience), portfolio]));
  const portfolioExps = tagged.flatMap(({ kind, experience }) => {
    const expPortfolio = portfoliosByExperience.get(String(experience._id));
    if (!expPortfolio && isPublic) return [];
    if (expPortfolio && isPublic && !expPortfolio.description) return [];
    return [{
      _id: expPortfolio?._id.toString(),
      ...(expPortfolio?._rev && { _rev: expPortfolio._rev }),
      kind,
      experience,
      description: expPortfolio?.description || '',
    }];
  });

  return { isAdmin: !isPublic, portfolioExps: portfolioExps as any };
};

const NAV_TTL_MS = 10 * 60_000; // entries become public when their start date passes, without a content change

type NavRead = { generation: number; promise: Promise<boolean> };
type NavCache = { generation: number; at: number; value: boolean; pending: NavRead | null };
const navCache = processState<NavCache>('hasPublicPortfolio', () => ({ generation: -1, at: 0, value: false, pending: null }));

/**
 * Whether visitors would see at least one project on /portfolio (the nav shows the link only then). Cached until the
 * content changes or for NAV_TTL_MS; concurrent callers share one read.
 */
export const hasPublicPortfolio = async (db: Db): Promise<boolean> => {
  const generation = getContentGeneration();
  if (navCache.generation === generation && Date.now() - navCache.at < NAV_TTL_MS) return navCache.value;
  if (navCache.pending?.generation === generation) return navCache.pending.promise;
  const promise = loadPortfolioData(db, { audience: 'public' }).then(({ portfolioExps }) => {
    const value = publicProjects(portfolioExps, Date.now()).length > 0;
    // An older read finishing late must not replace a newer answer.
    if (generation >= navCache.generation) Object.assign(navCache, { generation, at: Date.now(), value });
    return value;
  }).finally(() => { if (navCache.pending?.promise === promise) navCache.pending = null; });
  navCache.pending = { generation, promise };
  return promise;
};

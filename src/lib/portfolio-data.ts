import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import { IPortfolioExperience } from '@/components/portfolio/PortfolioExperience';
import { sanitizePersistedRecords } from '@/lib/record-validation';
import { getImages, IMAGES_URL } from '@/pages/api/portfolio/file';
import type { Audience } from '@/lib/resume-data';

const LIMIT = 500;
const MAX_TIME_MS = 5000;

export interface IPortfolioData {
  forExport: boolean;
  isAdmin: boolean;
  portfolioExps: IPortfolioExperience[];
  photosList: string[];
}

export const loadPortfolioData = async (db: Db, { audience }: { audience: Audience }): Promise<IPortfolioData> => {
  const isPublic = audience === 'public';
  const filterCurrent: any = { endDate: 0 };
  const filterPast: any = { endDate: { $gt: 0 } };
  const sortCurrent: any = { startDate: -1 };
  const sortPast: any = { endDate: -1 };
  let photosList: string[] = [];

  if (isPublic) {
    filterCurrent.startDate = { $lt: new Date().getTime() };
    filterCurrent.isVisible = true;
    filterPast.isVisible = true;
  } else {
    photosList = await getImages(IMAGES_URL);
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

  const experiences = [...jobExperiences, ...education, ...internships, ...projects];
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
  const portfolioExps = experiences.flatMap((experience) => {
    const expPortfolio = portfoliosByExperience.get(String(experience._id));
    if (!expPortfolio && isPublic) return [];
    if (expPortfolio && isPublic && !expPortfolio.description) return [];
    return [{
      _id: expPortfolio?._id.toString(),
      experience,
      description: expPortfolio?.description || '',
    }];
  });

  return { forExport: false, isAdmin: !isPublic, portfolioExps: portfolioExps as any, photosList };
};

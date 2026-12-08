import type { Db } from 'mongodb';
import { IResumeProps } from '@/components/resume/common';
import { sanitizePersistedRecords } from '@/lib/record-validation';

export type Audience = 'public' | 'admin';

const LIMIT = 500;
const MAX_TIME_MS = 5000;

const readAll = async (db: Db, name: string, filter: Record<string, unknown>) =>
  sanitizePersistedRecords(name as any, await db.collection(name).find(filter).limit(LIMIT).maxTimeMS(MAX_TIME_MS).toArray());

export const loadResumeData = async (
  db: Db,
  {
    audience,
    shortVersion = false,
    revealContact = false,
  }: {
    audience: Audience;
    shortVersion?: boolean;
    /** Keep private contact fields (phone) while applying the public filters: the owner's own PDF export. */
    revealContact?: boolean;
  },
): Promise<IResumeProps> => {
  const [personalInfoRecord, skillsRecord] = await Promise.all([
    db.collection('personalInfo').findOne({}, { maxTimeMS: MAX_TIME_MS }),
    db.collection('skills').findOne({}, { maxTimeMS: MAX_TIME_MS }),
  ]);
  const personalInfo = sanitizePersistedRecords('personalInfo', personalInfoRecord ? [personalInfoRecord] : [])[0];
  const skills = sanitizePersistedRecords('skills', skillsRecord ? [skillsRecord] : [])[0];
  if (!personalInfo || !skills) {
    throw new Error('Resume data is not initialized: personalInfo and skills records are required.');
  }
  const isPublic = audience === 'public';
  if (isPublic && !revealContact) personalInfo['phone'] = '';

  const now = new Date().getTime();
  const visible = isPublic ? { isVisible: true } : {};
  const started = isPublic ? { isVisible: true, startDate: { $lt: now } } : {};

  const [resumeSections, jobExperience, education, internships, languages, certifications, projects, publications, hobbies] =
    await Promise.all([
      readAll(db, 'resumeSections', visible),
      readAll(db, 'jobExperience', started),
      readAll(db, 'education', started),
      readAll(db, 'internships', started),
      readAll(db, 'languages', visible),
      readAll(db, 'certifications', visible),
      readAll(db, 'projects', started),
      readAll(db, 'publications', visible),
      readAll(db, 'hobbies', visible),
    ]);

  return {
    shortVersion,
    forExport: false,
    isAdmin: !isPublic,
    resumeSections,
    personalInfo,
    jobExperience,
    education,
    internships,
    skills,
    languages,
    certifications,
    projects,
    publications,
    hobbies,
  } as IResumeProps;
};

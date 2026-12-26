import type { Db } from 'mongodb';
import { IResumeProps } from '@/lib/cv-types';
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
    revealContact = false,
    onePageChoices = false,
  }: {
    audience: Audience;
    /** Keep private contact fields (phone) while applying the public filters: the owner's own PDF export. */
    revealContact?: boolean;
    /** Keep the owner's `onePage` choices with the public audience: only the one-page PDF needs them. */
    onePageChoices?: boolean;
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
  // No public page shows the birth date, so it never leaves the server, not even in the owner's PDF.
  if (isPublic) delete personalInfo.birthday;

  const now = new Date().getTime();
  const visible = isPublic ? { isVisible: true } : {};
  const started = isPublic ? { isVisible: true, startDate: { $lt: now } } : {};

  const [resumeSections, jobExperience, education, internships, languages, certifications, projects, publications, hobbies] =
    await Promise.all([
      readAll(db, 'resumeSections', {}),
      readAll(db, 'jobExperience', started),
      readAll(db, 'education', started),
      readAll(db, 'internships', started),
      readAll(db, 'languages', visible),
      readAll(db, 'certifications', visible),
      readAll(db, 'projects', started),
      readAll(db, 'publications', visible),
      readAll(db, 'hobbies', visible),
    ]);

  // Hiding a section hides its records too. Only an explicit record does: internships may have none.
  // Languages are a row of Skills and follow it (a section record of their own has no control in the editor).
  const hidden = new Set(isPublic ? resumeSections.filter((s) => s.isVisible === false).map((s) => s.name) : []);
  // Stored but shown by no public page.
  const shown = (name: string, records: any[]) => {
    if (hidden.has(name)) return [];
    if (isPublic) {
      for (const record of records) {
        delete record.credentialId;
        delete record.issuerLink;
      }
    }
    return records;
  };

  if (isPublic && !onePageChoices) {
    for (const records of [resumeSections, jobExperience, education, internships, certifications, projects, publications]) {
      for (const record of records) delete record.onePage;
    }
  }

  return {
    isAdmin: !isPublic,
    resumeSections: isPublic ? resumeSections.filter((s) => s.isVisible === true) : resumeSections,
    personalInfo,
    jobExperience: shown('jobExperience', jobExperience),
    education: shown('education', education),
    internships: shown('internships', internships),
    skills: hidden.has('skills') ? { ...skills, description: '' } : skills,
    languages: hidden.has('skills') ? [] : languages,
    certifications: shown('certifications', certifications),
    projects: shown('projects', projects),
    publications: shown('publications', publications),
    hobbies: shown('hobbies', hobbies),
  } as IResumeProps;
};

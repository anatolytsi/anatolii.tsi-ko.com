import { createRoute } from '@/lib/api/route';
import { isAdminRequest } from '@/lib/admin-auth';
import { getDb } from '@/lib/mongodb';

const withoutId = <T extends { _id?: unknown }>(doc: T | null) => {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return rest;
};

const COLLECTIONS = [
  'resumeSections', 'jobExperience', 'education', 'internships', 'languages',
  'certifications', 'projects', 'publications', 'hobbies',
] as const;

export default createRoute('resume/export', {
  GET: async (req, res) => {
    if (!(await isAdminRequest(req, res))) return res.status(403).json({ error: 'Forbidden' });
    const db = await getDb();
    const personalInfo = await db.collection('personalInfo').findOne();
    const skills = await db.collection('skills').findOne();
    const lists: Record<string, unknown[]> = {};
    for (const name of COLLECTIONS) {
      lists[name] = (await db.collection(name).find({}).limit(500).toArray()).map(withoutId);
    }
    const { resumeSections, jobExperience, education, internships, languages, certifications, projects, publications, hobbies } = lists;
    return res.status(200).json({
      resumeSections,
      personalInfo: withoutId(personalInfo),
      jobExperience,
      education,
      internships,
      skills: withoutId(skills),
      languages,
      certifications,
      projects,
      publications,
      hobbies,
      homeContent: withoutId(await db.collection('homeContent').findOne()),
      homeCards: (await db.collection('homeCards').find({}).limit(500).toArray()).map(withoutId),
    });
  },
  POST: (_req, res) =>
    res.status(410).json({ error: 'Resume import is temporarily disabled while a validated, recoverable import workflow is being implemented.' }),
});

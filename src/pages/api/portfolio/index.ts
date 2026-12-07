import { createRoute } from '@/lib/api/route';
import { isAdminRequest } from '@/lib/admin-auth';
import { getDb } from '@/lib/mongodb';

export default createRoute('portfolio/export', {
  GET: async (req, res) => {
    if (!(await isAdminRequest(req, res))) return res.status(403).json({ error: 'Forbidden' });
    const db = await getDb();
    const find = (name: string) => db.collection(name).find({}).limit(500).toArray();
    const experiences = [
      ...(await find('jobExperience')),
      ...(await find('education')),
      ...(await find('internships')),
      ...(await find('projects')),
    ];
    const expPortfolios = (await Promise.all(experiences.map(async (experience) => {
      const found = await db.collection('expPortfolios').findOne({
        experience: { $in: [experience._id.toString(), experience._id] },
      });
      if (!found) return null;
      const { _id, ...rest } = found;
      return {
        ...JSON.parse(JSON.stringify(rest)),
        experience: {
          title: experience.title,
          startDate: experience.startDate,
          endDate: experience.endDate,
        },
      };
    }))).filter(Boolean);
    return res.status(200).json({ expPortfolios });
  },
  POST: (_req, res) =>
    res.status(410).json({ error: 'Portfolio import is temporarily disabled while a validated, recoverable import workflow is being implemented.' }),
});

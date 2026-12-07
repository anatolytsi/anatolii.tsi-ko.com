import { crudCollectionRoute } from '@/utils/resume/api-helper';

export const config = { api: { bodyParser: { sizeLimit: '64kb' } } };

export default crudCollectionRoute('certifications');

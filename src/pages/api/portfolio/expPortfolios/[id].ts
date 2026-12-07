import { crudRecordRoute } from '@/utils/resume/api-helper';

export const config = { api: { bodyParser: { sizeLimit: '64kb' } } };

export default crudRecordRoute('expPortfolios', { deletable: false });

import { hasTrustedOrigin, isAdminRequest } from '@/lib/admin-auth';
import { auditLog } from '@/lib/audit-log';
import { getClientIp } from '@/lib/client-ip';
import { createRoute } from '@/lib/api/route';
import { onContentChanged } from '@/lib/content-version';
import { getDb } from '@/lib/mongodb';
import { validateRecord } from '@/lib/record-validation';
import { allowRequestWithinLimit } from '@/lib/request-rate-limit';
import { ObjectId } from 'mongodb';
import type { NextApiRequest, NextApiResponse } from 'next';

const deny = (res: NextApiResponse, status = 403) => res.status(status).json({ error: status === 403 ? 'Forbidden' : 'Invalid request' });
const hasJsonContentType = (req: NextApiRequest) => (req.headers['content-type'] || '').toLowerCase().startsWith('application/json');
const objectIdFromQuery = (id: string | string[] | undefined) =>
  typeof id === 'string' && /^[a-f\d]{24}$/i.test(id) ? new ObjectId(id) : null;

const authorizeRead = async (req: NextApiRequest, res: NextApiResponse) => {
  if (!(await isAdminRequest(req, res))) {
    deny(res);
    return false;
  }
  return true;
};

const authorizeMutation = async (req: NextApiRequest, res: NextApiResponse, jsonBody = false) => {
  if (!(await isAdminRequest(req, res))) {
    deny(res);
    return false;
  }
  if (!hasTrustedOrigin(req) || (jsonBody && !hasJsonContentType(req))) {
    deny(res);
    return false;
  }
  if (!allowRequestWithinLimit(req, 'admin-write-minute', 60, 60_000) ||
      !allowRequestWithinLimit(req, 'admin-write-hour', 600, 60 * 60_000)) {
    res.status(429).json({ error: 'Too many changes; try again later' });
    return false;
  }
  return true;
};

const written = (req: NextApiRequest, collection: string, id: unknown, event: 'admin-write' | 'admin-delete' = 'admin-write') => {
  onContentChanged();
  auditLog(event, { collection, id: String(id), ip: getClientIp(req) });
};

const getOne = (collection: string) => async (req: NextApiRequest, res: NextApiResponse) => {
  if (!(await authorizeRead(req, res))) return;
  const id = objectIdFromQuery(req.query.id);
  if (!id) return deny(res, 400);
  const doc = await (await getDb()).collection(collection).findOne({ _id: id });
  return doc ? res.status(200).json(doc) : res.status(404).json({ error: 'Record not found' });
};

const getList = (collection: string) => async (req: NextApiRequest, res: NextApiResponse) => {
  if (!(await authorizeRead(req, res))) return;
  const docs = await (await getDb()).collection(collection).find({}).limit(500).maxTimeMS(5000).toArray();
  return res.status(200).json(docs);
};

const saveRecord = (collection: string, requireId: boolean) => async (req: NextApiRequest, res: NextApiResponse) => {
  let updateId: ObjectId | undefined;
  if (requireId) {
    const id = objectIdFromQuery(req.query.id);
    if (!id) return deny(res, 400);
    updateId = id;
  }
  if (!(await authorizeMutation(req, res, true))) return;
  const record = validateRecord(collection, req.body);
  if (!record) return res.status(400).json({ error: 'Invalid record' });
  const collectionRef = (await getDb()).collection(collection);
  if (updateId) {
    const result = await collectionRef.updateOne({ _id: updateId }, { $set: record });
    if (!result.matchedCount) return res.status(404).json({ error: 'Record not found' });
    written(req, collection, updateId);
    // The answer is the stored fields, not a re-read: a failed read after a successful write must not look like a
    // failed save (the editor would send it again).
    return res.status(200).json({ ...record, _id: updateId });
  }
  if (['personalInfo', 'skills'].includes(collection) && await collectionRef.countDocuments({}) > 0) {
    return res.status(409).json({ error: 'This collection allows one record only' });
  }
  if (await collectionRef.countDocuments({}) >= 500) {
    return res.status(409).json({ error: 'Collection record limit reached' });
  }
  const result = await collectionRef.insertOne(record);
  written(req, collection, result.insertedId);
  // No re-read (see above): for a create, a lost answer would make the editor insert the record twice.
  return res.status(201).json({ ...record, _id: result.insertedId });
};

const deleteRecord = (collection: string) => async (req: NextApiRequest, res: NextApiResponse) => {
  if (!(await authorizeMutation(req, res))) return;
  const id = objectIdFromQuery(req.query.id);
  if (!id) return deny(res, 400);
  const result = await (await getDb()).collection(collection).deleteOne({ _id: id });
  if (!result.deletedCount) return res.status(404).json({ error: 'Record not found' });
  written(req, collection, id, 'admin-delete');
  return res.status(200).json({ deleted: true });
};

export const crudCollectionRoute = (collection: string) =>
  createRoute(`${collection}/index`, { GET: getList(collection), POST: saveRecord(collection, false) });

/** `deletable: false` keeps collections that never had a DELETE handler (expPortfolios) answering 405. */
export const crudRecordRoute = (collection: string, { deletable = true }: { deletable?: boolean } = {}) =>
  createRoute(`${collection}/[id]`, {
    GET: getOne(collection),
    POST: saveRecord(collection, true),
    ...(deletable ? { DELETE: deleteRecord(collection) } : {}),
  });

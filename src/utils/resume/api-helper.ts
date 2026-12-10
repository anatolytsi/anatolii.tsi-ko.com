import { hasTrustedOrigin, isAdminRequest } from '@/lib/admin-auth';
import { auditLog } from '@/lib/audit-log';
import { getClientIp } from '@/lib/client-ip';
import { createRoute } from '@/lib/api/route';
import { onContentChanged } from '@/lib/content-version';
import { getDb } from '@/lib/mongodb';
import { validateRecord } from '@/lib/record-validation';
import { isRev, MAX_BASE, newRev } from '@/lib/revision';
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
  const { _base: base, ...input } = (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as Record<string, unknown>;
  const record = validateRecord(collection, input);
  if (!record) return res.status(400).json({ error: 'Invalid record' });
  // The revision this write stores, and (updates) the ones it may replace; null is a record that has none yet.
  const rev = isRev(input._rev) ? input._rev : newRev();
  if (base !== undefined &&
      !(Array.isArray(base) && base.length <= MAX_BASE && base.every((value) => value === null || isRev(value)))) {
    return res.status(400).json({ error: 'Invalid record' });
  }
  const stored = { ...record, _rev: rev };
  const collectionRef = (await getDb()).collection(collection);
  if (updateId) {
    // One filtered update, so nothing can change between the check and the write.
    const filter = base ? { _id: updateId, _rev: { $in: base } } : { _id: updateId };
    const result = await collectionRef.updateOne(filter, { $set: stored });
    if (!result.matchedCount) {
      if (base && await collectionRef.findOne({ _id: updateId }, { projection: { _id: 1 } })) {
        return res.status(409).json({
          error: 'this entry was changed in another tab or session. Copy your text, reload the page and edit it again',
        });
      }
      return res.status(404).json({ error: 'Record not found' });
    }
    written(req, collection, updateId);
    // The answer is the stored fields, not a re-read: a failed read after a successful write must not look like a
    // failed save (the editor would send it again).
    return res.status(200).json({ ...stored, _id: updateId });
  }
  // The editor names a new record itself (`_id`, 24 hex): a create sent again after a lost answer finds it stored
  // and updates it (the admin may have edited it since) instead of inserting a second copy. No new power: the
  // admin can update any record of the collection anyway.
  const clientId = objectIdFromQuery(typeof req.body?._id === 'string' ? req.body._id : undefined);
  const storeAgain = async (id: ObjectId) => {
    await collectionRef.updateOne({ _id: id }, { $set: stored });
    written(req, collection, id);
    return res.status(201).json({ ...stored, _id: id });
  };
  if (clientId && await collectionRef.findOne({ _id: clientId }, { projection: { _id: 1 } })) return storeAgain(clientId);
  if (['personalInfo', 'skills'].includes(collection) && await collectionRef.countDocuments({}) > 0) {
    return res.status(409).json({ error: 'This collection allows one record only' });
  }
  if (await collectionRef.countDocuments({}) >= 500) {
    return res.status(409).json({ error: 'Collection record limit reached' });
  }
  let result;
  try {
    result = await collectionRef.insertOne(clientId ? { ...stored, _id: clientId } : { ...stored });
  } catch (error) {
    // Two copies of the same create racing: the other one stored it.
    if (clientId && (error as { code?: number })?.code === 11000) return storeAgain(clientId);
    throw error;
  }
  written(req, collection, result.insertedId);
  // No re-read (see above).
  return res.status(201).json({ ...stored, _id: result.insertedId });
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

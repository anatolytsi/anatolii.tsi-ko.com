import { Db, MongoClient } from 'mongodb';
import { readRuntimeSecret } from '@/lib/runtime-secrets';

type MongoCache = { promise: Promise<MongoClient> | null };

// Kept on globalThis so dev-mode HMR reuses one client; production has a single module instance anyway.
const globalWithMongo = globalThis as typeof globalThis & { _mongoCache?: MongoCache };
const cache: MongoCache = globalWithMongo._mongoCache ?? (globalWithMongo._mongoCache = { promise: null });

const connect = (): Promise<MongoClient> => {
  // Read lazily so a missing secret fails the request (fail closed) instead of the build.
  const client = new MongoClient(readRuntimeSecret('MONGODB_URI'), {
    serverSelectionTimeoutMS: 5000,
    // Bound a hung connection: maxTimeMS only limits server-side work, not a stalled socket.
    socketTimeoutMS: 20000,
    maxPoolSize: 10,
    appName: 'anatolii-site',
  });
  const promise = client.connect().catch(async (error) => {
    // Do not keep a rejected promise forever: the next call retries the connection.
    if (cache.promise === promise) cache.promise = null;
    await client.close().catch(() => undefined);
    throw error;
  });
  return promise;
};

export const getMongoClient = (): Promise<MongoClient> => (cache.promise ??= connect());

export const getDb = async (): Promise<Db> => (await getMongoClient()).db(process.env.MONGODB_DB);

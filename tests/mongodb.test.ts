import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ options: [] as any[] }));

vi.mock('@/lib/runtime-secrets', () => ({ readRuntimeSecret: () => 'mongodb://127.0.0.1:1/test' }));
vi.mock('mongodb', () => ({
  MongoClient: class {
    constructor(_uri: string, options: unknown) { h.options.push(options); }
    connect() { return Promise.resolve(this); }
    close() { return Promise.resolve(); }
  },
}));

import { getMongoClient } from '@/lib/mongodb';

describe('mongodb client', () => {
  it('bounds stalled sockets and server selection', async () => {
    await getMongoClient();
    expect(h.options[0]).toMatchObject({
      serverSelectionTimeoutMS: expect.any(Number),
      socketTimeoutMS: expect.any(Number),
    });
  });
});

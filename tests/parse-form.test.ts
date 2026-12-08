import { describe, expect, it, vi } from 'vitest';

const fsMock = vi.hoisted(() => ({ stat: vi.fn(), mkdir: vi.fn() }));
vi.mock('fs/promises', () => fsMock);

import { parseForm } from '@/lib/parse-form';

const withTimeout = <T>(promise: Promise<T>, ms = 1000) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out: promise never settled')), ms))]);

describe('parseForm', () => {
  it('rejects instead of hanging when the upload directory cannot be created', async () => {
    fsMock.stat.mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }));
    fsMock.mkdir.mockRejectedValue(Object.assign(new Error('denied'), { code: 'EACCES' }));
    const req = { headers: { 'content-length': '10' } } as any;
    await expect(withTimeout(parseForm(req, '/uploads/test'))).rejects.toMatchObject({ code: 'EACCES' });
  });

  it('rejects when stat fails with something other than ENOENT', async () => {
    fsMock.stat.mockRejectedValue(Object.assign(new Error('io'), { code: 'EIO' }));
    fsMock.mkdir.mockReset();
    const req = { headers: { 'content-length': '10' } } as any;
    await expect(withTimeout(parseForm(req, '/uploads/test'))).rejects.toMatchObject({ code: 'EIO' });
    expect(fsMock.mkdir).not.toHaveBeenCalled();
  });

  it('rejects an oversized request with 413 before touching the disk', async () => {
    fsMock.stat.mockReset();
    const req = { headers: { 'content-length': String(13 * 1024 * 1024) } } as any;
    await expect(withTimeout(parseForm(req, '/uploads/test'))).rejects.toMatchObject({ httpCode: 413 });
    expect(fsMock.stat).not.toHaveBeenCalled();
  });
});

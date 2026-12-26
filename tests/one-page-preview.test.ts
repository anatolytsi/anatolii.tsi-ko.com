import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ current: null as null | { user: { role: string } } }));
const render = vi.hoisted(() => vi.fn(async () => JSON.stringify({ pages: 2, image: 'data:image/webp;base64,AA==', pageEnd: 0.8 })));
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => session.current) }));
vi.mock('@/lib/auth-options', () => ({ getAuthOptions: () => ({}) }));
vi.mock('@/lib/page-exports', () => ({ renderOnePagePreview: render }));

import route from '@/pages/api/resume/one-page-preview';
import { onContentChanged } from '@/lib/content-version';
import { ExportBusyError, resetExportServiceForTests } from '@/lib/export-service';
import { validateRecord } from '@/lib/record-validation';

const call = async (method = 'GET') => {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200, headersSent: false, writableEnded: false, body: undefined,
    setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; return res; },
    status: (code: number) => { res.statusCode = code; return res; },
    json: (value: unknown) => { res.body = value; res.headersSent = res.writableEnded = true; return res; },
  };
  await route({ method, headers: {}, query: {}, socket: {} } as any, res);
  return { status: res.statusCode, headers, body: res.body };
};

describe('GET /api/resume/one-page-preview', () => {
  beforeEach(() => { resetExportServiceForTests(); render.mockClear(); session.current = null; });

  it('refuses everyone but the admin, before rendering anything', async () => {
    expect((await call()).status).toBe(403);
    session.current = { user: { role: 'user' } };
    expect((await call()).status).toBe(403);
    expect(render).not.toHaveBeenCalled();
  });
  it('gives the admin the picture and its page count, never stored by caches, rendered again only after an edit', async () => {
    session.current = { user: { role: 'admin' } };
    const r = await call();
    expect(r.body).toEqual({ pages: 2, image: 'data:image/webp;base64,AA==', pageEnd: 0.8 });
    expect(r.headers['cache-control']).toBe('private, no-store');
    await call();
    expect(render).toHaveBeenCalledTimes(1);
    onContentChanged();
    await call();
    expect(render).toHaveBeenCalledTimes(2);
  });
  it('says when the renderer is busy, and is read-only', async () => {
    session.current = { user: { role: 'admin' } };
    render.mockRejectedValueOnce(new ExportBusyError());
    expect((await call()).status).toBe(503);
    expect((await call('POST')).status).toBe(405);
  });
});

describe('the onePage switch', () => {
  it('is an optional boolean on entries and sections', () => {
    const cert = { title: 'C', isVisible: true, date: Date.UTC(2020, 1, 1) };
    const section = { name: 'hobbies', order: 1, isVisible: true };
    expect(validateRecord('certifications', cert)).toEqual(cert);
    expect(validateRecord('certifications', { ...cert, onePage: false })).toEqual({ ...cert, onePage: false });
    expect(validateRecord('certifications', { ...cert, onePage: 'no' })).toBeNull();
    expect(validateRecord('resumeSections', { ...section, onePage: false })).toEqual({ ...section, onePage: false });
  });
});

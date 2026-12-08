import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const axiosMock = vi.hoisted(() => Object.assign(vi.fn(), { post: vi.fn() }));
vi.mock('axios', () => ({ default: axiosMock }));

import { compCreate, compDelete, compUpdate, uploadFile } from '@/components/resume/common/api-helpers';

const httpError = (status: number, error: string) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: { error } } });

describe('client API helpers', () => {
  const alert = vi.fn();
  const unhandled = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('window', { alert });
    process.on('unhandledRejection', unhandled);
  });
  afterEach(() => {
    process.off('unhandledRejection', unhandled);
    vi.unstubAllGlobals();
  });

  it('reports a rejected save to the admin instead of failing silently', async () => {
    axiosMock.mockRejectedValue(httpError(429, 'Too many requests'));
    const callback = vi.fn();
    await compUpdate('resume', 'languages', { title: 'x' }, 'id', callback);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(callback).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toContain('Too many requests');
    expect(unhandled).not.toHaveBeenCalled();
  });

  it.each([
    ['create', () => compCreate('resume', 'languages', {})],
    ['delete', () => compDelete('resume', 'languages', 'id')],
  ])('reports a failed %s', async (_name, call) => {
    axiosMock.mockRejectedValue(httpError(400, 'Invalid record'));
    await call();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('reports a failed upload without an HTTP response', async () => {
    axiosMock.post.mockRejectedValue(new Error('Network Error'));
    await uploadFile('resume', 'file', {});
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toContain('network error');
  });

  it('runs the callback on success without alerting', async () => {
    axiosMock.mockResolvedValue({ status: 201, data: { _id: '1' } });
    const callback = vi.fn();
    await compCreate('resume', 'languages', {}, callback);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const axiosMock = vi.hoisted(() => Object.assign(vi.fn(), { post: vi.fn() }));
const axiosLoads = vi.hoisted(() => ({ count: 0 }));
vi.mock('axios', () => { axiosLoads.count++; return { default: axiosMock }; });

import { compCreate, compDelete, compUpdate, forgetFailedWrites, resetApiErrorAlerts, retryFailedWrites, uploadFile, whenWritesSettled } from '@/components/resume/common/api-helpers';

const httpError = (status: number, error: string) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: { error } } });

describe('client API helpers', () => {
  const alert = vi.fn();
  const unhandled = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    resetApiErrorAlerts();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('window', { alert });
    process.on('unhandledRejection', unhandled);
  });
  afterEach(() => {
    process.off('unhandledRejection', unhandled);
    vi.unstubAllGlobals();
  });

  // Visitors load these helpers with every résumé list; only the admin's saves need axios.
  it('loads axios only when the first request is made', async () => {
    vi.resetModules();
    axiosLoads.count = 0;
    const helpers = await import('@/components/resume/common/api-helpers');
    expect(axiosLoads.count).toBe(0);
    axiosMock.mockResolvedValue({ status: 200, data: {} });
    await helpers.compUpdate('resume', 'languages', {}, 'id');
    expect(axiosLoads.count).toBe(1);
  });

  it('reports a save whose axios chunk fails to load', async () => {
    vi.resetModules();
    vi.doMock('axios', () => { throw new Error('Loading chunk failed'); });
    try {
      const helpers = await import('@/components/resume/common/api-helpers');
      const callback = vi.fn();
      await helpers.compUpdate('resume', 'languages', {}, 'id', callback);
      expect(callback).not.toHaveBeenCalled();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert.mock.calls[0][0]).toContain('network error');
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      vi.doMock('axios', () => { axiosLoads.count++; return { default: axiosMock }; });
    }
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

  it('shows one alert when several saves fail together', async () => {
    axiosMock.mockRejectedValue(new Error('Network Error'));
    await Promise.all([1, 2, 3].map((id) => compUpdate('resume', 'languages', {}, id)));
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('does not report a failing success callback as a failed save', async () => {
    axiosMock.mockResolvedValue({ status: 200, data: {} });
    const result = compUpdate('resume', 'languages', {}, 'id', () => { throw new Error('callback bug'); });
    await expect(result).rejects.toThrow('callback bug');
    expect(alert).not.toHaveBeenCalled();
  });

  // Leaving edit mode reloads the saved data: it must wait for every save, failed ones included.
  it('whenWritesSettled waits for pending writes, including failed ones', async () => {
    const order: string[] = [];
    let finishSave!: (value: unknown) => void;
    axiosMock.mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve; }));
    axiosMock.mockRejectedValueOnce(httpError(500, 'boom'));
    void compUpdate('resume', 'languages', {}, 'a', () => { order.push('save a'); });
    void compDelete('resume', 'languages', 'b');
    const settled = whenWritesSettled().then(() => order.push('settled'));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(order).toEqual([]);
    finishSave({ status: 200, data: {} });
    await settled;
    expect(order).toEqual(['save a', 'settled']);
    await expect(whenWritesSettled()).resolves.toBe(0);
  });

  it('whenWritesSettled counts the writes that failed while it waited', async () => {
    axiosMock.mockRejectedValueOnce(httpError(400, 'bad'));
    axiosMock.mockResolvedValueOnce({ status: 200, data: {} });
    void compUpdate('resume', 'languages', {}, 'a');
    void compUpdate('resume', 'languages', {}, 'b');
    await expect(whenWritesSettled()).resolves.toBe(1);
  });
});

describe('retrying failed saves', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    forgetFailedWrites();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  const retried = async () => {
    axiosMock.mockClear();
    axiosMock.mockResolvedValue({ status: 201, data: {} });
    retryFailedWrites();
    await whenWritesSettled();
    return axiosMock.mock.calls.map(([request]) => request.data);
  };
  const fail = () => axiosMock.mockRejectedValueOnce(httpError(500, 'down'));

  it('sends a failed save again, once', async () => {
    fail();
    await compUpdate('resume', 'languages', { n: 1 }, 'a');
    expect(await retried()).toEqual([{ n: 1 }]);
    expect(await retried()).toEqual([]);
  });

  it('drops a failed save that a newer write or a delete replaced', async () => {
    fail();
    await compUpdate('resume', 'languages', { n: 1 }, 'a');
    axiosMock.mockResolvedValue({ status: 200, data: {} });
    await compUpdate('resume', 'languages', { n: 2 }, 'a');
    fail();
    await compUpdate('resume', 'languages', { n: 3 }, 'b');
    await compDelete('resume', 'languages', 'b');
    expect(await retried()).toEqual([]);
  });

  it('retries a create only when it saves an edit', async () => {
    fail();
    await compCreate('resume', 'languages', { n: 'add' });
    fail();
    const callback = vi.fn();
    await compCreate('portfolio', 'expPortfolios', { n: 'edit' }, callback, 'portfolio:x');
    expect(await retried()).toEqual([{ n: 'edit' }]);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('forgets failed saves when the page goes away', async () => {
    fail();
    await compUpdate('resume', 'languages', { n: 1 }, 'a');
    forgetFailedWrites();
    expect(await retried()).toEqual([]);
  });
});

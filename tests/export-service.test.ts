import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportBusyError, getExport, resetExportServiceForTests } from '@/lib/export-service';
import { onContentChanged } from '@/lib/content-version';

describe('export service', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    resetExportServiceForTests();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('serves the second call from cache', async () => {
    const render = vi.fn(async () => 'a');
    expect(await getExport('preview:resume', render)).toBe('a');
    expect(await getExport('preview:resume', render)).toBe('a');
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('single-flights concurrent calls', async () => {
    const render = vi.fn(async () => { await new Promise((r) => setTimeout(r, 10)); return 'x'; });
    const [a, b] = await Promise.all([getExport('resume:full', render), getExport('resume:full', render)]);
    expect([a, b]).toEqual(['x', 'x']);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('re-renders after content changes', async () => {
    const render = vi.fn(async () => 'v');
    await getExport('portfolio:full', render);
    onContentChanged();
    await getExport('portfolio:full', render);
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('does not store a render that started before a content change', async () => {
    let finish!: () => void;
    const slow = vi.fn(() => new Promise<string>((r) => { finish = () => r('stale'); }));
    const pending = getExport('resume:full', slow);
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    onContentChanged();
    finish();
    expect(await pending).toBe('stale');
    const fresh = vi.fn(async () => 'fresh');
    expect(await getExport('resume:full', fresh)).toBe('fresh');
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it('does not cache failures', async () => {
    const failing = vi.fn(async () => { throw new Error('boom'); });
    await expect(getExport('resume:single', failing)).rejects.toThrow('boom');
    const ok = vi.fn(async () => 'ok');
    expect(await getExport('resume:single', ok)).toBe('ok');
  });

  it('expires entries after 1 hour', async () => {
    const render = vi.fn(async () => 'v');
    const now = Date.now();
    const spy = vi.spyOn(Date, 'now').mockReturnValue(now);
    await getExport('preview:portfolio', render);
    spy.mockReturnValue(now + 60 * 60_000 + 1);
    await getExport('preview:portfolio', render);
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('throws ExportBusyError when the slot wait times out', async () => {
    vi.useFakeTimers();
    const hang = vi.fn(() => new Promise<string>(() => {}));
    void getExport('resume:full', hang);
    await vi.advanceTimersByTimeAsync(0);
    const waiting = getExport('portfolio:full', async () => 'p');
    const assertion = expect(waiting).rejects.toBeInstanceOf(ExportBusyError);
    await vi.advanceTimersByTimeAsync(60_001);
    await assertion;
  });
});

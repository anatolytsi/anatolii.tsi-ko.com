import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportBusyError, getExport, isExportCached, resetExportServiceForTests } from '@/lib/export-service';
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
    expect(await getExport('resume:full', render)).toBe('a');
    expect(await getExport('resume:full', render)).toBe('a');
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

  it('serves the stale value after 1 hour and refreshes in the background', async () => {
    vi.useFakeTimers();
    const render = vi.fn(async () => 'v');
    await getExport('portfolio:full', render);
    await vi.advanceTimersByTimeAsync(60 * 60_000 + 1);
    expect(await getExport('portfolio:full', render)).toBe('v');
    await vi.advanceTimersByTimeAsync(0);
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

  describe('stale-while-revalidate and warm-up', () => {
    const HOUR = 60 * 60_000;

    it('serves a stale same-generation entry immediately and refreshes once in the background', async () => {
      vi.useFakeTimers();
      await getExport('portfolio:full', async () => 'old');
      await vi.advanceTimersByTimeAsync(HOUR + 1);
      let finish!: () => void;
      const render = vi.fn(() => new Promise<string>((r) => { finish = () => r('new'); }));
      expect(isExportCached('portfolio:full')).toBe(true);
      expect(await getExport('portfolio:full', render)).toBe('old');
      expect(await getExport('portfolio:full', render)).toBe('old');
      await vi.advanceTimersByTimeAsync(0);
      expect(render).toHaveBeenCalledTimes(1);
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(await getExport('portfolio:full', render)).toBe('new');
      expect(render).toHaveBeenCalledTimes(1);
    });

    it('does not serve an entry of another generation stale', async () => {
      vi.useFakeTimers();
      await getExport('portfolio:full', async () => 'old');
      await vi.advanceTimersByTimeAsync(HOUR + 1);
      onContentChanged();
      expect(isExportCached('portfolio:full')).toBe(false);
      expect(await getExport('portfolio:full', async () => 'fresh')).toBe('fresh');
    });

    it('does not reject the caller when the background refresh fails', async () => {
      vi.useFakeTimers();
      await getExport('portfolio:full', async () => 'old');
      await vi.advanceTimersByTimeAsync(HOUR + 1);
      const failing = vi.fn(async () => { throw new Error('boom'); });
      await expect(getExport('portfolio:full', failing)).resolves.toBe('old');
      await vi.advanceTimersByTimeAsync(0);
      expect(failing).toHaveBeenCalledTimes(1);
    });

    it('backs off 5 minutes after a failed background refresh', async () => {
      vi.useFakeTimers();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await getExport('portfolio:full', async () => 'old');
      await vi.advanceTimersByTimeAsync(HOUR + 1);
      const failing = vi.fn(async () => { throw new Error('boom'); });
      await expect(getExport('portfolio:full', failing)).resolves.toBe('old');
      await vi.advanceTimersByTimeAsync(0);
      expect(failing).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      await expect(getExport('portfolio:full', failing)).resolves.toBe('old');
      await vi.advanceTimersByTimeAsync(0);
      expect(failing).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000 + 1);
      await expect(getExport('portfolio:full', failing)).resolves.toBe('old');
      await vi.advanceTimersByTimeAsync(0);
      expect(failing).toHaveBeenCalledTimes(2);
    });

    it('a newer change stops an in-progress warm-up loop', async () => {
      vi.useFakeTimers();
      let finish!: () => void;
      let calls = 0;
      const first = vi.fn(() => {
        calls += 1;
        return calls === 1 ? Promise.resolve('a') : new Promise<string>((r) => { finish = () => r('a2'); });
      });
      const second = vi.fn(async () => 'b');
      await getExport('resume:full', first);
      await getExport('portfolio:full', second);
      onContentChanged();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(first).toHaveBeenCalledTimes(2);
      onContentChanged();
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('warms public keys once, 10 s after a content change, never :owner keys', async () => {
      vi.useFakeTimers();
      const pub = vi.fn(async () => 'p');
      const owner = vi.fn(async () => 'o');
      await getExport('resume:full', pub);
      await getExport('resume:full:owner', owner);
      onContentChanged();
      await vi.advanceTimersByTimeAsync(9_999);
      expect(pub).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(pub).toHaveBeenCalledTimes(2);
      expect(owner).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(pub).toHaveBeenCalledTimes(2);
    });

    it('debounces several changes into one warm-up', async () => {
      vi.useFakeTimers();
      const pub = vi.fn(async () => 'p');
      await getExport('portfolio:full', pub);
      onContentChanged();
      await vi.advanceTimersByTimeAsync(6_000);
      onContentChanged();
      await vi.advanceTimersByTimeAsync(6_000);
      expect(pub).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(4_000);
      expect(pub).toHaveBeenCalledTimes(2);
    });
  });
});

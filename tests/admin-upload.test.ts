import { afterEach, describe, expect, it, vi } from 'vitest';

import { uploadImage } from '@/components/admin/forms';

/** The editors' upload client (photo, write-up images): resolves to the URL, or rejects with a message to show. */
describe('uploadImage', () => {
  afterEach(() => vi.unstubAllGlobals());
  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'a.jpg', { type: 'image/jpeg' });
  const answer = (status: number, body: string) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': 'application/json' } })));

  it('posts the file as `media` to the area and resolves to the first URL', async () => {
    answer(200, JSON.stringify({ data: { urls: ['/api/portfolio/file/media-x-900w.jpg'] }, error: null }));
    await expect(uploadImage(file, 'portfolio')).resolves.toBe('/api/portfolio/file/media-x-900w.jpg');
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('/api/portfolio/file');
    expect((init.body as FormData).get('media')).toBeInstanceOf(File);
  });
  it("rejects with the server's error status, even if the answer carries a URL", async () => {
    answer(400, JSON.stringify({ data: { urls: ['/x'] }, error: 'Only valid JPEG, PNG, GIF, and WebP images are supported.' }));
    await expect(uploadImage(file)).rejects.toThrow('Only valid JPEG');
  });
  it('rejects with the status when the answer is not JSON (a proxy error page)', async () => {
    answer(502, '<html>Bad gateway</html>');
    await expect(uploadImage(file)).rejects.toThrow('HTTP 502');
  });
  it('rejects on an OK answer without a URL', async () => {
    answer(200, JSON.stringify({ data: { urls: [] }, error: null }));
    await expect(uploadImage(file)).rejects.toThrow('HTTP 200');
  });
  it('rejects when the request never gets an answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(uploadImage(file)).rejects.toThrow('Failed to fetch');
  });
});

const isSafePath = (value: string) =>
  value.startsWith('/') && !value.startsWith('//') && !/[\\\u0000-\u001f\u007f]/.test(value);

/**
 * The page to open after signing in. A same-site path is kept ("/resume", "/portfolio?x=1"). An absolute URL, which
 * NextAuth sends when it redirects to the sign-in page, is kept as its path only when its origin is `origin`.
 * Anything else, including other hosts, protocol-relative "//host" and backslash tricks ("/\host"), gives "/".
 */
export const safeCallbackUrl = (raw: unknown, origin?: string): string => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || value.length > 2048) return '/';
  if (isSafePath(value)) return value;
  if (!origin || /[\\\u0000-\u001f\u007f]/.test(value)) return '/';
  try {
    const url = new URL(value);
    if (url.origin !== origin) return '/';
    const path = url.pathname + url.search + url.hash;
    return isSafePath(path) ? path : '/';
  } catch {
    return '/';
  }
};

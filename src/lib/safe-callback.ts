/**
 * The page to open after signing in. Only a same-site path is accepted ("/resume", "/portfolio?x=1"); anything else,
 * including absolute URLs, protocol-relative "//host" and backslash tricks ("/\host"), falls back to "/".
 */
export const safeCallbackUrl = (raw: unknown): string => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string' || value.length > 2048) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return '/';
  return value;
};

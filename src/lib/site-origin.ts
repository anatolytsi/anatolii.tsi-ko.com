/** The canonical public origin (no trailing slash), for absolute URLs in link previews. Empty if unset or invalid. */
export const siteOrigin = (): string => {
  try {
    return new URL(process.env.NEXTAUTH_URL ?? '').origin;
  } catch {
    return '';
  }
};
